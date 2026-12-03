import { lt, sql } from "drizzle-orm";
import type { BaseDeDades } from "@/lib/db";
import { limitPeticions } from "@/lib/db/schema";

/**
 * Límit de peticions per clau (p. ex. «seguiment» + empremta de la IP), guardat
 * a la base de dades perquè una funció serverless no comparteix memòria entre
 * instàncies i un comptador en memòria no frenaria res.
 *
 * Finestra fixa: la primera petició obre una finestra de `finestraSegons`; les
 * següents dins d'ella sumen. Passada la finestra, el comptador torna a 1. És
 * una sola ordre atòmica, així que dues peticions simultànies no es trepitgen.
 * Una finestra fixa deixa passar, en el pitjor cas, el doble del màxim a
 * cavall de dues finestres: per a aquest ús (frenar abusos, no facturar) és
 * suficient i més simple que una finestra lliscant.
 */

export interface OpcionsLimit {
  clau: string;
  /** Peticions permeses dins la finestra. */
  maxim: number;
  finestraSegons: number;
}

export interface ResultatLimit {
  permesa: boolean;
  /** Segons que falten perquè s'obri una finestra nova; 0 si és permesa. */
  reintentarEnSegons: number;
}

/** Les files més velles que això ja no serveixen a cap finestra. */
const CADUCITAT_FILES_SEGONS = 60 * 60 * 24;

export async function comprovaLimit(
  db: BaseDeDades,
  { clau, maxim, finestraSegons }: OpcionsLimit,
): Promise<ResultatLimit> {
  const finestraCaducada = sql`${limitPeticions.finestraInici} < now() - make_interval(secs => ${finestraSegons})`;

  const [fila] = await db
    .insert(limitPeticions)
    .values({ clau, comptador: 1 })
    .onConflictDoUpdate({
      target: limitPeticions.clau,
      set: {
        comptador: sql`case when ${finestraCaducada} then 1 else ${limitPeticions.comptador} + 1 end`,
        finestraInici: sql`case when ${finestraCaducada} then now() else ${limitPeticions.finestraInici} end`,
      },
    })
    .returning({
      comptador: limitPeticions.comptador,
      restants: sql<number>`greatest(0, ceil(extract(epoch from (${limitPeticions.finestraInici} + make_interval(secs => ${finestraSegons}) - now()))))::int`,
    });

  if (!fila) throw new Error("No s'ha pogut comptar la petició.");

  // Neteja barata: només quan s'obre una finestra nova.
  if (fila.comptador === 1) {
    await db
      .delete(limitPeticions)
      .where(lt(limitPeticions.finestraInici, sql`now() - make_interval(secs => ${CADUCITAT_FILES_SEGONS})`));
  }

  return fila.comptador <= maxim
    ? { permesa: true, reintentarEnSegons: 0 }
    : { permesa: false, reintentarEnSegons: Math.max(1, fila.restants) };
}
