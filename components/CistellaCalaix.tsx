"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { NavLink } from "@/components/NavLink";
import { QuantityStepper } from "@/components/QuantityStepper";
import { ProductImage } from "@/components/ProductImage";
import { clauArticle, useCart } from "@/context/cart";
import { useBotiga } from "@/context/botiga";
import { calculaEnviamentCents } from "@/lib/comanda/enviament";
import { iniciaPagament } from "@/lib/comanda/pagament-client";
import { getMida, getProducteById } from "@/lib/data";

const formatEuros = new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR" });

function formataEuros(cents: number): string {
  return formatEuros.format(cents / 100);
}

/**
 * Calaix lateral de la cistella (ADR-008, arquitectura.md): substitueix la
 * pantalla `Cistella` que hi havia abans. Es munta un únic cop a
 * `app/page.tsx`, per sobre de qualsevol pantalla activa, i el seu estat
 * obert/tancat viu a `context/cart.tsx` — així es pot obrir des del botó
 * flotant de `SiteHeader.tsx` sense navegar-hi ni perdre la pantalla on
 * l'usuari estava.
 *
 * En continuar, envia la cistella a `/api/checkout` i porta el client a
 * Stripe Checkout (ADR-021, pas 5). La cistella NO es buida aquí: si el
 * client torna enrere des de Stripe, la troba; es buida a
 * `/comanda/confirmada`, un cop pagat. El contingut es guarda a
 * `localStorage` (context/cart.tsx) perquè no es perdi en recarregar.
 */
export function CistellaCalaix() {
  const {
    articles,
    actualitzarQuantitat,
    actualitzarComentari,
    eliminar,
    totalArticles,
    totalPreu,
    calaixObert,
    tancarCalaix,
  } = useCart();
  const { esExhaurit } = useBotiga();
  // Un ram es pot exhaurir (ADR-014) quan ja és a la cistella d'algú: cal
  // aturar-ho abans de confirmar, no només a la botiga.
  const articlesExhaurits = articles.filter((article) => esExhaurit(article.productId));
  const [preparantPagament, setPreparantPagament] = useState(false);
  const [condicionsAcceptades, setCondicionsAcceptades] = useState(false);
  const [errorPagament, setErrorPagament] = useState<string | null>(null);
  const importProductesCents = Math.round(totalPreu * 100);
  const importEnviamentCents = calculaEnviamentCents(importProductesCents);
  const panellRef = useRef<HTMLDivElement | null>(null);
  const tancarBtnRef = useRef<HTMLButtonElement | null>(null);

  // Bloqueja l'scroll de fons i mou el focus al botó de tancar mentre el
  // calaix està obert; en tancar-se, torna el focus al botó que l'ha obert
  // (WCAG 2.2 — 2.4.3 ordre de focus, 2.1.2 sense trampa de teclat).
  useEffect(() => {
    if (!calaixObert) return;
    const cosAbans = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    tancarBtnRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") tancarCalaix();
    }
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = cosAbans;
      window.removeEventListener("keydown", handleKeyDown);
      document.getElementById("boto-cistella")?.focus();
    };
  }, [calaixObert, tancarCalaix]);

  // Si el client torna enrere des de Stripe, el navegador pot restaurar la
  // pàgina tal com era, amb el botó encara bloquejat: es desbloqueja.
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) setPreparantPagament(false);
    }
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  async function handleContinuarAlPagament() {
    if (articlesExhaurits.length > 0 || preparantPagament || !condicionsAcceptades) return;
    setPreparantPagament(true);
    setErrorPagament(null);
    const resultat = await iniciaPagament(articles);
    if (resultat.ok) {
      // El botó es queda bloquejat fins que el navegador canvia de pàgina.
      window.location.assign(resultat.url);
      return;
    }
    setErrorPagament(resultat.missatge);
    setPreparantPagament(false);
  }

  function handleTancar() {
    tancarCalaix();
    setErrorPagament(null);
  }

  return (
    <>
      <div
        className={`calaix-fons${calaixObert ? " calaix-fons--visible" : ""}`}
        onClick={handleTancar}
        aria-hidden="true"
      />
      <aside
        className={`calaix-cistella${calaixObert ? " calaix-cistella--obert" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Cistella"
        aria-hidden={!calaixObert}
        ref={panellRef}
      >
        <div className="calaix-capcalera">
          <h2>La teva cistella</h2>
          <button
            type="button"
            className="calaix-tancar"
            aria-label="Tancar la cistella"
            onClick={handleTancar}
            ref={tancarBtnRef}
            tabIndex={calaixObert ? 0 : -1}
          >
            ✕
          </button>
        </div>

        {articles.length === 0 ? (
          <div className="calaix-cos calaix-buit">
            <p>Encara no hi has afegit cap ram.</p>
            <NavLink
              to="botiga"
              className="boto boto-principal"
              onNavigate={handleTancar}
              tabIndex={calaixObert ? 0 : -1}
            >
              Anar als rams
            </NavLink>
          </div>
        ) : (
          <>
            <div className="calaix-cos">
              <ul className="calaix-llista">
                {articles.map((article) => {
                  const producte = getProducteById(article.productId);
                  const mida = producte ? getMida(producte, article.midaId) : undefined;
                  if (!producte || !mida) return null;
                  const clau = clauArticle(article.productId, article.midaId);
                  const etiquetaMida =
                    producte.mides.length > 1 ? `${producte.nom}, mida ${mida.etiqueta}` : producte.nom;
                  return (
                    <li className="calaix-article" key={clau}>
                      <div className="calaix-article-foto placeholder">
                        <ProductImage producte={producte} sizes="64px" decoratiu />
                      </div>
                      <div className="calaix-article-info">
                        <div className="calaix-article-capcalera">
                          <p className="producte-nom">
                            {producte.nom}
                            {producte.mides.length > 1 && (
                              <span className="calaix-mida"> · {mida.etiqueta}</span>
                            )}
                            {esExhaurit(article.productId) && (
                              <span className="calaix-exhaurit">Exhaurit</span>
                            )}
                          </p>
                          <button
                            type="button"
                            className="calaix-eliminar"
                            aria-label={`Eliminar ${etiquetaMida} de la cistella`}
                            onClick={() => eliminar(article.productId, article.midaId)}
                            tabIndex={calaixObert ? 0 : -1}
                          >
                            ✕
                          </button>
                        </div>
                        <div className="calaix-article-camp">
                          <QuantityStepper
                            id={`calaix-quantitat-${clau}`}
                            value={article.quantitat}
                            onChange={(quantitat) =>
                              actualitzarQuantitat(article.productId, article.midaId, quantitat)
                            }
                          />
                          <span className="calaix-article-preu">
                            {formatEuros.format(mida.preu * article.quantitat)}
                          </span>
                        </div>
                        <div className="camp calaix-article-comentari">
                          <label htmlFor={`calaix-comentari-${clau}`}>
                            Comentari (opcional)
                          </label>
                          <input
                            type="text"
                            id={`calaix-comentari-${clau}`}
                            placeholder="Per exemple, sense targeta de regal"
                            maxLength={140}
                            value={article.comentari}
                            onChange={(event) =>
                              actualitzarComentari(
                                article.productId,
                                article.midaId,
                                event.target.value,
                              )
                            }
                            tabIndex={calaixObert ? 0 : -1}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="calaix-resum">
              <div className="calaix-resum-linia">
                <span>{totalArticles === 1 ? "1 article" : `${totalArticles} articles`}</span>
                <span>{formataEuros(importProductesCents)}</span>
              </div>
              <div className="calaix-resum-linia">
                <span>Enviament</span>
                <span>{importEnviamentCents === 0 ? "Gratuït" : formataEuros(importEnviamentCents)}</span>
              </div>
              <div className="calaix-resum-linia calaix-resum-total">
                <span>Total</span>
                <span>{formataEuros(importProductesCents + importEnviamentCents)}</span>
              </div>
              {articlesExhaurits.length > 0 && (
                <p className="calaix-avis">
                  {articlesExhaurits.length === 1
                    ? "Un dels rams s'ha exhaurit mentre era a la cistella."
                    : "Alguns rams s'han exhaurit mentre eren a la cistella."}{" "}
                  Treu-lo de la cistella per poder continuar al pagament.
                </p>
              )}
              {errorPagament !== null && (
                <p className="calaix-avis" role="alert">
                  {errorPagament}
                </p>
              )}
              <p className="calaix-nota">
                Enviament gratuït a partir de 45 €; per sota, 4,90 €. Pagaràs en
                una pàgina segura de Stripe, on també escriuràs l&apos;adreça
                d&apos;enviament.
              </p>
              <label className="calaix-acceptacio" htmlFor="calaix-condicions">
                <input
                  type="checkbox"
                  id="calaix-condicions"
                  checked={condicionsAcceptades}
                  onChange={(event) => setCondicionsAcceptades(event.target.checked)}
                  tabIndex={calaixObert ? 0 : -1}
                />
                <span>
                  He llegit i accepto les{" "}
                  <Link href="/condicions-de-venda" target="_blank" tabIndex={calaixObert ? 0 : -1}>
                    condicions de venda
                  </Link>{" "}
                  i la{" "}
                  <Link href="/privacitat" target="_blank" tabIndex={calaixObert ? 0 : -1}>
                    política de privacitat
                  </Link>
                  .
                </span>
              </label>
              <button
                type="button"
                className="boto boto-principal"
                style={{ width: "100%" }}
                onClick={handleContinuarAlPagament}
                disabled={
                  articlesExhaurits.length > 0 || preparantPagament || !condicionsAcceptades
                }
                aria-busy={preparantPagament}
                tabIndex={calaixObert ? 0 : -1}
              >
                {preparantPagament ? "Preparant el pagament…" : "Continuar al pagament"}
              </button>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
