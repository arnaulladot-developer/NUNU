"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { consultaSeguimentAccio } from "@/app/seguiment/actions";
import type { ComandaSeguiment } from "@/lib/comanda/seguiment";
import { CONTACTE, type EstatComanda } from "@/lib/data";

/** Camí d'una comanda; la cancel·lació és una sortida i no hi surt. */
const PASSOS: Exclude<EstatComanda, "Cancel·lada">[] = ["Comprat", "Tramitat", "Enviat", "Arribat"];

const TITOLS: Record<EstatComanda, string> = {
  Comprat: "Hem rebut la teva comanda",
  Tramitat: "La Núria està preparant la teva comanda",
  Enviat: "La teva comanda ja està enviada",
  Arribat: "La teva comanda ha arribat",
  "Cancel·lada": "Aquesta comanda s'ha cancel·lat",
};

const formatEuros = new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR" });
const formatData = new Intl.DateTimeFormat("ca-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

/**
 * Seguiment públic d'una comanda: el client posa el número de comanda i el
 * correu amb què ha pagat, i el servidor li diu en quin punt és. No es mostra
 * mai l'adreça ni el telèfon (`lib/comanda/seguiment.ts`).
 */
export function Seguiment() {
  const [resultat, setResultat] = useState<ComandaSeguiment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [consultant, setConsultant] = useState(false);
  const [comanda, setComanda] = useState("");
  const [correu, setCorreu] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConsultant(true);
    setError(null);
    try {
      const resposta = await consultaSeguimentAccio(comanda, correu);
      if (resposta.ok) {
        setResultat(resposta.comanda);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setError(resposta.missatge);
      }
    } catch {
      setError("No s'ha pogut consultar la comanda. Torna-ho a provar d'aquí a una estona.");
    } finally {
      setConsultant(false);
    }
  }

  function handleTornar() {
    setResultat(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const posicio = resultat ? PASSOS.findIndex((passo) => passo === resultat.estat) : -1;

  return (
    <section>
      <SiteHeader />

      <main id="contingut">
      {!resultat && (
        <div className="contenidor">
          <div className="seguiment-cerca">
            <div className="seguiment-cerca-graella">
              <div className="seguiment-cerca-foto placeholder">
                <Image
                  src="/assets/foto-seguiment.jpg"
                  alt="Fotografia d'exemple — preparació d'una comanda"
                  fill
                  sizes="(max-width: 800px) 100vw, 50vw"
                  style={{ objectFit: "cover" }}
                />
                <span className="badge-exemple">
                  Foto d&apos;exemple — pendent de confirmar
                </span>
              </div>
              <div className="seguiment-cerca-info">
                <p className="num-comanda">Seguiment de comanda</p>
                <h1>Consulta l&apos;estat del teu ram</h1>
                <p className="seguiment-intro">
                  Escriu el número de comanda i el correu electrònic amb què
                  has pagat.
                </p>
                <form onSubmit={handleSubmit}>
                  {error && (
                    <p className="admin-avis" role="alert">
                      {error}
                    </p>
                  )}
                  <div className="camp">
                    <label htmlFor="seg-comanda">Número de comanda</label>
                    <input
                      type="text"
                      id="seg-comanda"
                      name="seg-comanda"
                      placeholder="Per exemple, NF-7QXT2M9K"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      value={comanda}
                      onChange={(event) => setComanda(event.target.value)}
                      required
                    />
                  </div>
                  <div className="camp">
                    <label htmlFor="seg-correu">
                      Correu electrònic de la comanda
                    </label>
                    <input
                      type="email"
                      id="seg-correu"
                      name="seg-correu"
                      placeholder="nom@exemple.cat"
                      autoComplete="email"
                      value={correu}
                      onChange={(event) => setCorreu(event.target.value)}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="boto boto-principal"
                    style={{ width: "100%" }}
                    disabled={consultant}
                  >
                    {consultant ? "Consultant…" : "Veure l'estat"}
                  </button>
                </form>
                <p className="contacte-nota">
                  El número de comanda és el que vas veure en acabar de pagar
                  i comença per NF-. Si no el trobes, escriu-nos per WhatsApp:{" "}
                  <a href={CONTACTE.whatsappHref}>{CONTACTE.telefon}</a>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {resultat && (
        <div className="contenidor-estret">
          <div className="seguiment">
            <button
              type="button"
              className="enllac-fletxa enllac-fletxa--enrere seguiment-nova-cerca"
              onClick={handleTornar}
            >
              <span className="fletxa" aria-hidden="true" />
              Fer una altra cerca
            </button>
            <div className="seguiment-cap">
              <p className="num-comanda">Comanda {resultat.id}</p>
              <h1>{TITOLS[resultat.estat]}</h1>
            </div>

            {posicio >= 0 && (
              <div className="estats">
                {PASSOS.map((passo, index) => (
                  <div
                    key={passo}
                    className={`estat${index < posicio ? " fet" : ""}${index === posicio ? " actual" : ""}`}
                  >
                    <div className="punt" />
                    <span>{passo}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="seguiment-detall">
              {resultat.linies.map((linia) => (
                <p key={`${linia.nomProducte}:${linia.etiquetaMida}`}>
                  <strong>{linia.nomProducte}</strong> ({linia.etiquetaMida}) × {linia.quantitat}
                </p>
              ))}
              <p>
                Enviament:{" "}
                {resultat.importEnviamentCents === 0
                  ? "gratuït"
                  : formatEuros.format(resultat.importEnviamentCents / 100)}
                {" · "}Total: {formatEuros.format(resultat.importTotalCents / 100)}
              </p>
              <p>Pagada el {formatData.format(new Date(resultat.pagatEl))}.</p>
              <p>
                Qualsevol dubte, escriu-nos per WhatsApp:{" "}
                <a href={CONTACTE.whatsappHref}>{CONTACTE.telefon}</a>.
              </p>
            </div>
          </div>
        </div>
      )}
      </main>

      <SiteFooter />
    </section>
  );
}
