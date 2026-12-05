"use client";

import { useState, type FormEvent } from "react";
import { enviaContacteAccio } from "@/app/contacte/actions";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { CONTACTE } from "@/lib/data";

/**
 * Formulari per a encàrrecs a mida. Envia la sol·licitud al correu de la
 * Núria (`app/contacte/actions.ts`); el client veu el resultat real, mai una
 * confirmació simulada.
 */
export function Contacte() {
  const [enviat, setEnviat] = useState(false);
  const [enviant, setEnviant] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviant) return;
    const formulari = new FormData(event.currentTarget);
    setEnviant(true);
    setError(null);
    try {
      const resultat = await enviaContacteAccio({
        tipus: formulari.get("tipus"),
        data: formulari.get("data-acte"),
        lloc: formulari.get("lloc"),
        detalls: formulari.get("detalls"),
        correu: formulari.get("contacte-email"),
        web: formulari.get("web"),
      });
      if (resultat.ok) setEnviat(true);
      else setError(resultat.missatge);
    } catch {
      setError(
        "No s'ha pogut enviar el missatge. Comprova la connexió i torna-ho a provar, o escriu-nos per WhatsApp.",
      );
    } finally {
      setEnviant(false);
    }
  }

  return (
    <section>
      <SiteHeader />
      <main id="contingut" className="contenidor">
        <div className="pagina-cap">
          <h1>Explica&apos;ns el teu projecte</h1>
          <p>
            Casament, esdeveniment o decoració. Amb aquestes dades, la Núria
            et respon ja amb una proposta concreta — sense els tres missatges
            d&apos;anada i tornada d&apos;avui.
          </p>
        </div>
        <div className="contacte-graella">
          {enviat ? (
            <div className="seguiment-detall">
              <p>
                <strong>Missatge enviat.</strong>
              </p>
              <p>
                Gràcies! La Núria ha rebut la teva sol·licitud i et respondrà
                al correu que ens has deixat.
              </p>
              <p>
                Qualsevol dubte mentrestant, escriu-nos per WhatsApp:{" "}
                <a href={CONTACTE.whatsappHref}>{CONTACTE.telefon}</a>.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="camp">
                <label htmlFor="tipus">Tipus d&apos;acte</label>
                <select id="tipus" name="tipus" defaultValue="Casament">
                  <option>Casament</option>
                  <option>Esdeveniment d&apos;empresa</option>
                  <option>Decoració</option>
                  <option>Altres</option>
                </select>
              </div>
              <div className="camp">
                <label htmlFor="data-acte">Data prevista</label>
                <input type="date" id="data-acte" name="data-acte" />
              </div>
              <div className="camp">
                <label htmlFor="lloc">Lloc</label>
                <input
                  type="text"
                  id="lloc"
                  name="lloc"
                  placeholder="Ciutat o espai"
                />
              </div>
              <div className="camp">
                <label htmlFor="detalls">Explica&apos;ns-ho una mica més</label>
                <textarea
                  id="detalls"
                  name="detalls"
                  rows={4}
                  placeholder="Nombre de convidats, estil, pressupost aproximat…"
                />
              </div>
              <div className="camp">
                <label htmlFor="contacte-email">El teu correu</label>
                <input
                  type="email"
                  id="contacte-email"
                  name="contacte-email"
                  placeholder="nom@exemple.cat"
                  required
                />
              </div>
              <div className="camp-trampa" aria-hidden="true">
                <label htmlFor="contacte-web">No omplis aquest camp</label>
                <input
                  type="text"
                  id="contacte-web"
                  name="web"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
              {error !== null && (
                <p className="formulari-error" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="boto boto-principal sobre-clar"
                style={{ border: "1px solid var(--accent)", width: "100%" }}
                disabled={enviant}
                aria-busy={enviant}
              >
                {enviant ? "Enviant…" : "Enviar la petició"}
              </button>
            </form>
          )}
          <div className="contacte-info">
            <h2>També ens trobes a</h2>
            <dl>
              <dt>Telèfon i WhatsApp</dt>
              <dd>
                <a href={CONTACTE.whatsappHref}>{CONTACTE.telefon}</a>
              </dd>
              <dt>Correu</dt>
              <dd>
                <a href={`mailto:${CONTACTE.correu}`}>{CONTACTE.correu}</a>
              </dd>
              <dt>Instagram</dt>
              <dd>
                <a
                  href={CONTACTE.instagramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {CONTACTE.instagram}
                </a>
              </dd>
            </dl>
            <p className="contacte-nota">
              Botiga exclusivament en línia — sense local físic. Enviem a tot
              Espanya.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </section>
  );
}
