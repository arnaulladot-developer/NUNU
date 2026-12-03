"use server";

import { headers } from "next/headers";
import { consultaSeguiment, cercaComandaSeguiment, type ResultatSeguiment } from "@/lib/comanda/seguiment";
import { baseDeDades } from "@/lib/db";
import { limitaVisitant } from "@/lib/limit";

/** Consultes permeses per visitant: 10 cada 10 minuts. Una persona en fa 1 o 2. */
const LIMIT = { maxim: 10, finestraSegons: 600 };

/**
 * Seguiment públic d'una comanda. Com tota acció de servidor, és un punt
 * d'entrada públic: valida l'entrada, limita les consultes per visitant i no
 * retorna cap dada que no sigui del que s'ha preguntat.
 */
export async function consultaSeguimentAccio(
  numero: string,
  correu: string,
): Promise<ResultatSeguiment> {
  const capcaleres = await headers();
  return consultaSeguiment(
    { numero, correu },
    {
      permet: () => limitaVisitant("seguiment", capcaleres, LIMIT),
      cerca: (n, c) => cercaComandaSeguiment(baseDeDades(), n, c),
    },
  );
}
