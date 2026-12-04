"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Sollicituds } from "@/components/admin/Sollicituds";
import { ProductImage } from "@/components/ProductImage";
import { canviaEstatAccio, estableixExhauritAccio, sortirAccio } from "@/app/admin/actions";
import type { ComandaAdmin } from "@/lib/comanda/admin";
import type { SollicitudAdmin } from "@/lib/contacte/repositori";
import { ESTATS_COMANDA, PRODUCTES, preuDesDe, type EstatComanda } from "@/lib/data";

/** Només els estats que compten com a feina pendent per a la propietària. */
const ESTATS_PENDENTS: EstatComanda[] = ["Comprat", "Tramitat"];

const formatEuros = new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR" });
const formatData = new Intl.DateTimeFormat("ca-ES", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Madrid",
});

function euros(cents: number): string {
  return formatEuros.format(cents / 100);
}

function classeEstat(estat: EstatComanda): string {
  return estat
    .toLowerCase()
    .replace("·", "")
    .replace(/[^a-z]/g, "");
}

interface AdminProps {
  comandes: ComandaAdmin[];
  /** Identificadors dels productes exhaurits. */
  exhaurits: string[];
  /** Missatges del formulari de contacte, les noves primer. */
  sollicituds: SollicitudAdmin[];
}

/**
 * Panell intern de la propietària (ADR-021, pas 6): comandes pagades, canvi
 * d'estat i control de quins productes estan exhaurits. Les dades i les
 * accions viuen al servidor; la pàgina (`app/admin/page.tsx`) ja ha comprovat
 * la sessió i cada acció la torna a comprovar. El canvi es veu a l'instant i
 * es desfà sol si el servidor el rebutja.
 */
export function Admin({ comandes, exhaurits, sollicituds }: AdminProps) {
  const router = useRouter();
  const [, iniciaTransicio] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [comandesVistes, canviaComandaVista] = useOptimistic(
    comandes,
    (actuals, canvi: { id: string; estat: EstatComanda }) =>
      actuals.map((comanda) =>
        comanda.id === canvi.id ? { ...comanda, estat: canvi.estat } : comanda,
      ),
  );
  const [exhauritsVistos, canviaExhauritVist] = useOptimistic(
    exhaurits,
    (actuals, canvi: { productId: string; exhaurit: boolean }) =>
      canvi.exhaurit
        ? [...new Set([...actuals, canvi.productId])]
        : actuals.filter((id) => id !== canvi.productId),
  );

  const pendents = comandesVistes.filter((comanda) =>
    ESTATS_PENDENTS.includes(comanda.estat),
  ).length;
  const enviades = comandesVistes.filter((comanda) => comanda.estat === "Enviat").length;
  const sollicitudsNoves = sollicituds.filter((sollicitud) => sollicitud.estat === "nova").length;

  function resol(resultat: { ok: boolean; missatge?: string }) {
    if (resultat.ok) {
      setError(null);
      return;
    }
    setError(resultat.missatge ?? "No s'ha pogut desar el canvi.");
    router.refresh();
  }

  function handleEstat(comandaId: string, estat: EstatComanda) {
    iniciaTransicio(async () => {
      canviaComandaVista({ id: comandaId, estat });
      resol(await canviaEstatAccio(comandaId, estat));
    });
  }

  function handleExhaurit(productId: string, exhaurit: boolean) {
    iniciaTransicio(async () => {
      canviaExhauritVist({ productId, exhaurit });
      resol(await estableixExhauritAccio(productId, exhaurit));
    });
  }

  function handleSortir() {
    iniciaTransicio(async () => {
      await sortirAccio();
      router.push("/admin/entrada");
      router.refresh();
    });
  }

  return (
    <section>
      <header className="admin-barra">
        <div className="admin-barra-marca">
          <Image
            src="/assets/logo.jpg"
            alt=""
            width={72}
            height={72}
            className="admin-barra-logo"
          />
          <div>
            <p className="admin-barra-titol">Zona privada</p>
            <p className="admin-barra-subtitol">Nunu Flowers</p>
          </div>
        </div>
        {/* `sobre-clar` és obligatori aquí: el botó secundari base porta text
            i vora en color paper perquè està pensat per anar sobre una foto,
            i sobre el fons clar del panell quedaria invisible. */}
        <button
          type="button"
          className="boto boto-secundari sobre-clar"
          onClick={handleSortir}
        >
          Sortir
        </button>
      </header>

      <div className="contenidor admin">
        {error && (
          <p className="admin-avis" role="alert">
            {error}
          </p>
        )}

        <div className="admin-resum">
          <div className="admin-xifra">
            <span className="admin-xifra-valor">{comandesVistes.length}</span>
            <span className="admin-xifra-etiqueta">Comandes pagades</span>
          </div>
          <div className="admin-xifra">
            <span className="admin-xifra-valor">{pendents}</span>
            <span className="admin-xifra-etiqueta">Per preparar</span>
          </div>
          <div className="admin-xifra">
            <span className="admin-xifra-valor">{enviades}</span>
            <span className="admin-xifra-etiqueta">En camí</span>
          </div>
          <div className="admin-xifra">
            <span className="admin-xifra-valor">{sollicitudsNoves}</span>
            <span className="admin-xifra-etiqueta">Sol·licituds noves</span>
          </div>
          <div className="admin-xifra">
            <span className="admin-xifra-valor">{exhauritsVistos.length}</span>
            <span className="admin-xifra-etiqueta">Productes exhaurits</span>
          </div>
        </div>

        <section className="admin-seccio">
          <div className="admin-seccio-cap">
            <h2>Comandes</h2>
            <p>Només hi surten les comandes ja pagades, les més recents primer.</p>
          </div>

          {comandesVistes.length === 0 ? (
            <div className="seguiment-detall">
              <p>
                <strong>Encara no hi ha cap comanda pagada.</strong>
              </p>
              <p>Quan un client pagui, la comanda apareixerà aquí amb les seves dades.</p>
            </div>
          ) : (
            <div className="admin-comandes">
              {comandesVistes.map((comanda) => (
                <article key={comanda.id} className="admin-comanda">
                  <div className="admin-comanda-cap">
                    <div>
                      <p className="admin-comanda-id">{comanda.id}</p>
                      <p className="admin-comanda-data">
                        Pagada el {formatData.format(new Date(comanda.pagatEl))}
                      </p>
                    </div>
                    <span className={`admin-estat admin-estat--${classeEstat(comanda.estat)}`}>
                      {comanda.estat}
                    </span>
                  </div>

                  <div className="admin-comanda-cos">
                    <div className="admin-comanda-bloc">
                      <p className="admin-etiqueta">Client</p>
                      <p>{comanda.client}</p>
                      <p className="admin-suau">{comanda.correu}</p>
                      <p className="admin-suau">{comanda.telefon}</p>
                    </div>
                    <div className="admin-comanda-bloc">
                      <p className="admin-etiqueta">Enviament</p>
                      <p>{comanda.adreca}</p>
                    </div>
                    <div className="admin-comanda-bloc">
                      <p className="admin-etiqueta">Comanda</p>
                      {comanda.linies.map((linia) => (
                        <p key={`${linia.productId}:${linia.etiquetaMida}`}>
                          {linia.nomProducte} ({linia.etiquetaMida}) × {linia.quantitat}
                        </p>
                      ))}
                      <p className="admin-suau">
                        Enviament:{" "}
                        {comanda.importEnviamentCents === 0
                          ? "gratuït"
                          : euros(comanda.importEnviamentCents)}
                      </p>
                      <p className="admin-total">{euros(comanda.importTotalCents)}</p>
                    </div>
                  </div>

                  {comanda.linies
                    .filter((linia) => linia.comentari)
                    .map((linia) => (
                      <p key={`nota-${linia.productId}:${linia.etiquetaMida}`} className="admin-comentari">
                        <span className="admin-etiqueta">Nota del client · {linia.nomProducte}</span>
                        {linia.comentari}
                      </p>
                    ))}

                  <div className="admin-comanda-accions">
                    <label htmlFor={`estat-${comanda.id}`}>Estat</label>
                    <select
                      id={`estat-${comanda.id}`}
                      value={comanda.estat}
                      onChange={(event) =>
                        handleEstat(comanda.id, event.target.value as EstatComanda)
                      }
                    >
                      {ESTATS_COMANDA.map((estat) => (
                        <option key={estat} value={estat}>
                          {estat}
                        </option>
                      ))}
                    </select>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <Sollicituds sollicituds={sollicituds} alResultat={resol} />

        <section className="admin-seccio">
          <div className="admin-seccio-cap">
            <h2>Estoc</h2>
            <p>
              Marca un producte com a exhaurit i deixarà d&apos;acceptar comandes a la
              botiga fins que el tornis a activar. La botiga pot trigar uns segons a
              mostrar el canvi.
            </p>
          </div>

          <div className="admin-estoc">
            {PRODUCTES.map((producte) => {
              const fora = exhauritsVistos.includes(producte.id);
              return (
                <article
                  key={producte.id}
                  className={`admin-ram${fora ? " admin-ram--exhaurit" : ""}`}
                >
                  <div className="admin-ram-foto">
                    <ProductImage producte={producte} sizes="120px" decoratiu />
                  </div>
                  <div className="admin-ram-info">
                    <p className="admin-ram-nom">{producte.nom}</p>
                    <p className="admin-suau">des de {preuDesDe(producte)} €</p>
                    <p className={`admin-ram-estat${fora ? " admin-ram-estat--fora" : ""}`}>
                      {fora ? "Exhaurit" : "A la venda"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`boto ${
                      fora ? "boto-principal" : "boto-secundari sobre-clar"
                    } admin-ram-boto`}
                    onClick={() => handleExhaurit(producte.id, !fora)}
                  >
                    {fora ? "Tornar a vendre" : "Marcar exhaurit"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
}
