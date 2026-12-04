"use server";

import { headers } from "next/headers";
import { processaContacte, type ResultatContacte } from "@/lib/contacte/contacte";
import { desaSollicitud, netejaSollicitudsAntigues } from "@/lib/contacte/repositori";
import { enviaCorreu } from "@/lib/correu/resend";
import { baseDeDades } from "@/lib/db";
import { entornCorreu } from "@/lib/env";
import { limitaVisitant } from "@/lib/limit";

/** Missatges permesos per visitant: 5 cada hora. Una persona en deixa 1 o 2. */
const LIMIT = { maxim: 5, finestraSegons: 3_600 };

/** Sense la clau de Resend, la sol·licitud es desa igualment i només no hi ha avís. */
function entornAvis(): ReturnType<typeof entornCorreu> | null {
  try {
    return entornCorreu();
  } catch (error) {
    console.error(
      "Contacte: no hi ha avís per correu (configuració del correu incompleta).",
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

/**
 * Punt d'entrada públic del formulari de contacte: valida, limita per
 * visitant, desa la sol·licitud (que la Núria veu al panell) i, si hi ha
 * Resend configurat, l'avisa per correu. Mai retorna detalls interns.
 */
export async function enviaContacteAccio(entrada: unknown): Promise<ResultatContacte> {
  const capcaleres = await headers();

  const entorn = entornAvis();

  return processaContacte(entrada, {
    permet: () => limitaVisitant("contacte", capcaleres, LIMIT),
    desa: async (dades) => {
      const db = baseDeDades();
      // És de manteniment: si falla, la sol·licitud nova s'ha de desar igualment.
      try {
        await netejaSollicitudsAntigues(db);
      } catch (error) {
        console.error(
          "Contacte: no s'han pogut esborrar les sol·licituds antigues.",
          error instanceof Error ? error.message : String(error),
        );
      }
      await desaSollicitud(db, dades);
    },
    avisa: entorn
      ? async (missatge) => {
          await enviaCorreu(
            { a: entorn.CORREU_DESTINATARI, ...missatge },
            { clau: entorn.RESEND_API_KEY, remitent: entorn.CORREU_REMITENT },
          );
        }
      : undefined,
  });
}
