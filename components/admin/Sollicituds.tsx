"use client";

import { useOptimistic, useState, useTransition } from "react";
import { canviaEstatSollicitudAccio, esborraSollicitudAccio } from "@/app/admin/actions";
import { adrecaRespondre } from "@/lib/contacte/resposta";
import type { SollicitudAdmin } from "@/lib/contacte/repositori";
import type { EstatSollicitud } from "@/lib/db/schema";

const formatRebuda = new Intl.DateTimeFormat("ca-ES", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Madrid",
});
// La data de l'acte no té hora: es llegeix en UTC perquè no es mogui de dia.
const formatActe = new Intl.DateTimeFormat("ca-ES", { dateStyle: "long", timeZone: "UTC" });

const ETIQUETA_ESTAT: Record<EstatSollicitud, string> = {
  nova: "Nova",
  gestionada: "Gestionada",
};

type Canvi =
  | { tipus: "estat"; id: number; estat: EstatSollicitud }
  | { tipus: "esborra"; id: number };

/** Les noves primer; dins de cada grup es manté l'ordre del servidor (més recents primer). */
function ordena(sollicituds: SollicitudAdmin[]): SollicitudAdmin[] {
  const rang = (estat: EstatSollicitud) => (estat === "nova" ? 0 : 1);
  return [...sollicituds].sort((a, b) => rang(a.estat) - rang(b.estat));
}

interface SollicitudsProps {
  sollicituds: SollicitudAdmin[];
  /** Rep el resultat de cada acció: el panell mostra l'error i refresca si cal. */
  alResultat: (resultat: { ok: boolean; missatge?: string }) => void;
}

/**
 * Sol·licituds del formulari de contacte, dins el panell de la propietària. Les
 * dades i les accions viuen al servidor (`app/admin/actions.ts` comprova la
 * sessió a cada acció). El canvi es veu a l'instant i es desfà sol si el
 * servidor el rebutja. Esborrar només es pot fer amb les ja gestionades, i en
 * dos clics: és l'única acció que no es pot desfer.
 */
export function Sollicituds({ sollicituds, alResultat }: SollicitudsProps) {
  const [, iniciaTransicio] = useTransition();
  const [aEsborrar, setAEsborrar] = useState<number | null>(null);

  const [vistes, canviaVistes] = useOptimistic(sollicituds, (actuals, canvi: Canvi) =>
    canvi.tipus === "esborra"
      ? actuals.filter((sollicitud) => sollicitud.id !== canvi.id)
      : actuals.map((sollicitud) =>
          sollicitud.id === canvi.id ? { ...sollicitud, estat: canvi.estat } : sollicitud,
        ),
  );
  const ordenades = ordena(vistes);

  function handleEstat(id: number, estat: EstatSollicitud) {
    setAEsborrar(null);
    iniciaTransicio(async () => {
      canviaVistes({ tipus: "estat", id, estat });
      alResultat(await canviaEstatSollicitudAccio(id, estat));
    });
  }

  function handleEsborra(id: number) {
    setAEsborrar(null);
    iniciaTransicio(async () => {
      canviaVistes({ tipus: "esborra", id });
      alResultat(await esborraSollicitudAccio(id));
    });
  }

  return (
    <section className="admin-seccio" aria-labelledby="admin-sollicituds-titol">
      <div className="admin-seccio-cap">
        <h2 id="admin-sollicituds-titol">Sol·licituds</h2>
        <p>
          Missatges del formulari de contacte (casaments, esdeveniments i decoració). Les noves
          surten primer.
        </p>
      </div>

      {ordenades.length === 0 ? (
        <div className="seguiment-detall">
          <p>
            <strong>Encara no hi ha cap sol·licitud.</strong>
          </p>
          <p>Quan algú ompli el formulari de Contacte, apareixerà aquí amb les seves dades.</p>
        </div>
      ) : (
        <div className="admin-comandes">
          {ordenades.map((sollicitud) => (
            <article key={sollicitud.id} className="admin-comanda">
              <div className="admin-comanda-cap">
                <div>
                  <p className="admin-comanda-id">{sollicitud.tipus}</p>
                  <p className="admin-comanda-data">
                    Rebuda el {formatRebuda.format(new Date(sollicitud.creadaEl))}
                  </p>
                </div>
                <span className={`admin-estat admin-estat--${sollicitud.estat}`}>
                  {ETIQUETA_ESTAT[sollicitud.estat]}
                </span>
              </div>

              <div className="admin-comanda-cos admin-sollicitud-cos">
                <div className="admin-comanda-bloc">
                  <p className="admin-etiqueta">Client</p>
                  <p className="admin-sollicitud-correu">{sollicitud.correu}</p>
                </div>
                <div className="admin-comanda-bloc">
                  <p className="admin-etiqueta">Acte</p>
                  <p>
                    {sollicitud.dataActe
                      ? formatActe.format(new Date(`${sollicitud.dataActe}T00:00:00Z`))
                      : "Sense data indicada"}
                  </p>
                  <p className="admin-suau">{sollicitud.lloc || "Sense lloc indicat"}</p>
                </div>
                <div className="admin-comanda-bloc">
                  <p className="admin-etiqueta">Detalls</p>
                  <p className="admin-sollicitud-detalls">
                    {sollicitud.detalls || "No n'ha afegit cap detall."}
                  </p>
                </div>
              </div>

              <div className="admin-comanda-accions admin-sollicitud-accions">
                <a
                  className="boto boto-principal"
                  href={adrecaRespondre(sollicitud.correu, sollicitud.tipus)}
                >
                  Respondre per correu
                </a>
                {sollicitud.estat === "nova" ? (
                  <button
                    type="button"
                    className="boto boto-secundari sobre-clar"
                    onClick={() => handleEstat(sollicitud.id, "gestionada")}
                  >
                    Marcar com a gestionada
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="boto boto-secundari sobre-clar"
                      onClick={() => handleEstat(sollicitud.id, "nova")}
                    >
                      Tornar a marcar com a nova
                    </button>
                    {aEsborrar === sollicitud.id ? (
                      <>
                        <button
                          type="button"
                          className="boto boto-principal"
                          onClick={() => handleEsborra(sollicitud.id)}
                        >
                          Esborrar per sempre
                        </button>
                        <button
                          type="button"
                          className="boto boto-secundari sobre-clar"
                          onClick={() => setAEsborrar(null)}
                        >
                          Cancel·lar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="boto boto-secundari sobre-clar"
                        onClick={() => setAEsborrar(sollicitud.id)}
                      >
                        Esborrar
                      </button>
                    )}
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
