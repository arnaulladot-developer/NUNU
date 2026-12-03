"use server";

import { headers } from "next/headers";
import {
  MISSATGE_NO_DISPONIBLE,
  processaContacte,
  type ResultatContacte,
} from "@/lib/contacte/contacte";
import { enviaCorreu } from "@/lib/correu/resend";
import { entornCorreu } from "@/lib/env";
import { limitaVisitant } from "@/lib/limit";

/** Missatges permesos per visitant: 5 cada hora. Una persona en deixa 1 o 2. */
const LIMIT = { maxim: 5, finestraSegons: 3_600 };

/**
 * Envia al correu de la Núria la sol·licitud del formulari de contacte. Punt
 * d'entrada públic: valida, limita per visitant i no retorna detalls interns.
 */
export async function enviaContacteAccio(entrada: unknown): Promise<ResultatContacte> {
  const capcaleres = await headers();

  let entorn;
  try {
    entorn = entornCorreu();
  } catch (error) {
    console.error(
      "Contacte: configuració del correu incompleta.",
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, motiu: "no-disponible", missatge: MISSATGE_NO_DISPONIBLE };
  }

  return processaContacte(entrada, {
    permet: () => limitaVisitant("contacte", capcaleres, LIMIT),
    envia: async (missatge) => {
      await enviaCorreu(
        { a: entorn.CORREU_DESTINATARI, ...missatge },
        { clau: entorn.RESEND_API_KEY, remitent: entorn.CORREU_REMITENT },
      );
    },
  });
}
