import { and, desc, eq, lt, sql } from "drizzle-orm";
import type { BaseDeDades } from "@/lib/db";
import {
  sollicitudsContacte,
  type EstatSollicitud,
  type SollicitudFila,
} from "@/lib/db/schema";
import type { DadesContacte } from "./contacte";

/**
 * Sol·licituds del formulari de contacte. Rep la base de dades per paràmetre,
 * com `lib/comanda/repositori.ts`. No comprova qui el crida: `desaSollicitud`
 * és pública (la crida el formulari) i la resta només la criden les accions
 * del panell, que ja han comprovat la sessió.
 */

export interface SollicitudAdmin {
  id: number;
  /** Moment de recepció, en format ISO: es formata al navegador. */
  creadaEl: string;
  estat: EstatSollicitud;
  tipus: string;
  /** Data de l'acte (YYYY-MM-DD) o `null` si el client no l'ha indicada. */
  dataActe: string | null;
  lloc: string;
  detalls: string;
  correu: string;
}

export async function desaSollicitud(db: BaseDeDades, dades: DadesContacte): Promise<void> {
  await db.insert(sollicitudsContacte).values({
    tipus: dades.tipus,
    dataActe: dades.data === "" ? null : dades.data,
    lloc: dades.lloc,
    detalls: dades.detalls,
    correu: dades.correu,
  });
}

function aAdmin(fila: SollicitudFila): SollicitudAdmin {
  return {
    id: fila.id,
    creadaEl: fila.creadaEl.toISOString(),
    estat: fila.estat,
    tipus: fila.tipus,
    dataActe: fila.dataActe,
    lloc: fila.lloc,
    detalls: fila.detalls,
    correu: fila.correu,
  };
}

/** Les noves primer (les que cal respondre) i dins de cada grup, les més recents. */
export async function llistaSollicituds(db: BaseDeDades): Promise<SollicitudAdmin[]> {
  const files = await db
    .select()
    .from(sollicitudsContacte)
    .orderBy(
      // «nova» va abans que «gestionada» a l'enumeració, així que l'ordre
      // ascendent de l'estat posa les noves primer.
      sollicitudsContacte.estat,
      desc(sollicitudsContacte.creadaEl),
      desc(sollicitudsContacte.id),
    );
  return files.map(aAdmin);
}

/** Retorna `false` si la sol·licitud no existeix. */
export async function canviaEstatSollicitud(
  db: BaseDeDades,
  id: number,
  estat: EstatSollicitud,
): Promise<boolean> {
  const afectades = await db
    .update(sollicitudsContacte)
    .set({ estat })
    .where(eq(sollicitudsContacte.id, id))
    .returning({ id: sollicitudsContacte.id });
  return afectades.length > 0;
}

/**
 * Esborra una sol·licitud ja gestionada. Només les gestionades: així una
 * sol·licitud nova no es pot perdre per error. Retorna `false` si no existeix
 * o encara és nova.
 */
export async function esborraSollicitud(db: BaseDeDades, id: number): Promise<boolean> {
  const afectades = await db
    .delete(sollicitudsContacte)
    .where(and(eq(sollicitudsContacte.id, id), eq(sollicitudsContacte.estat, "gestionada")))
    .returning({ id: sollicitudsContacte.id });
  return afectades.length > 0;
}

/**
 * Mesos que es conserven les sol·licituds. La política de privacitat promet
 * «com a molt un any»: aquest valor ha de seguir sent coherent amb aquest text.
 */
export const MESOS_CONSERVACIO_SOLLICITUDS = 12;

/**
 * Esborra les sol·licituds més velles que `mesos`, siguin de l'estat que siguin.
 * No hi ha cap tasca programada: es crida quan arriba una sol·licitud nova i
 * quan la Núria obre el panell. Retorna quantes n'ha esborrat.
 */
export async function netejaSollicitudsAntigues(
  db: BaseDeDades,
  mesos: number = MESOS_CONSERVACIO_SOLLICITUDS,
): Promise<number> {
  const esborrades = await db
    .delete(sollicitudsContacte)
    .where(lt(sollicitudsContacte.creadaEl, sql`now() - make_interval(months => ${mesos})`))
    .returning({ id: sollicitudsContacte.id });
  return esborrades.length;
}
