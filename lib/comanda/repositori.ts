import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { BaseDeDades } from "@/lib/db";
import { comandaArticles, comandes, ramsExhaurits } from "@/lib/db/schema";
import { generaIdComanda } from "./id";
import type { ResumComanda } from "./preus";

/**
 * Accés a les comandes. Rep la base de dades per paràmetre, no la importa:
 * així les proves poden fer servir una base de dades de prova i cap mòdul
 * d'aquí obre connexions per si sol.
 */

/** Intents de generar un número de comanda lliure abans de donar-ho per perdut. */
const INTENTS_ID = 5;

/** Codi de Postgres per a «viola una restricció d'unicitat». */
const CODI_VIOLACIO_UNICITAT = "23505";

/**
 * Drizzle embolcalla l'error del controlador i el deixa a `cause`; es mira tota
 * la cadena perquè no depengui de com l'embolcalli cada versió.
 */
function esConflicteIdComanda(error: unknown): boolean {
  for (let actual = error; actual instanceof Error; actual = actual.cause) {
    const { code, constraint } = actual as { code?: string; constraint?: string };
    if (code === CODI_VIOLACIO_UNICITAT && constraint === "comandes_pkey") {
      return true;
    }
  }
  return false;
}

/**
 * Desa la comanda com a pendent de pagament, amb els preus que ha calculat el
 * servidor. La comanda i les línies s'escriuen en una sola transacció: o hi és
 * tot o no hi és res. Retorna el número de comanda.
 */
export async function creaComandaPendent(
  db: BaseDeDades,
  resum: ResumComanda,
): Promise<string> {
  for (let intent = 0; intent < INTENTS_ID; intent++) {
    const id = generaIdComanda();
    try {
      await db.transaction(async (tx) => {
        await tx.insert(comandes).values({
          id,
          importProductesCents: resum.importProductesCents,
          importEnviamentCents: resum.importEnviamentCents,
          importTotalCents: resum.importTotalCents,
        });
        await tx
          .insert(comandaArticles)
          .values(resum.linies.map((linia) => ({ comandaId: id, ...linia })));
      });
      return id;
    } catch (error) {
      if (!esConflicteIdComanda(error)) throw error;
    }
  }
  throw new Error("No s'ha pogut generar un número de comanda lliure.");
}

/** Lliga la comanda pendent a la sessió de Stripe Checkout que l'ha de cobrar. */
export async function assignaSessioStripe(
  db: BaseDeDades,
  comandaId: string,
  sessioId: string,
): Promise<void> {
  await db
    .update(comandes)
    .set({ stripeSessioId: sessioId })
    .where(and(eq(comandes.id, comandaId), eq(comandes.estatPagament, "pendent")));
}

/** Descarta una comanda pendent que no ha arribat a tenir sessió de pagament. */
export async function marcaComandaCaducada(
  db: BaseDeDades,
  comandaId: string,
): Promise<void> {
  await db
    .update(comandes)
    .set({ estatPagament: "caducat" })
    .where(and(eq(comandes.id, comandaId), eq(comandes.estatPagament, "pendent")));
}

/**
 * Dies que es guarda una comanda que no s'ha pagat. Una sessió de Stripe
 * caduca en 24 hores, però un pagament asíncron (Bizum) pot confirmar-se dies
 * després i el webhook accepta pagaments tardans sobre comandes caducades:
 * esborrar-les massa aviat deixaria un cobrament sense comanda.
 */
export const DIES_COMANDA_NO_PAGADA = 30;

/**
 * Esborra les comandes pendents o caducades que ja no poden cobrar-se. Les
 * línies se'n van amb elles (`on delete cascade`). Només toca comandes sense
 * pagar, que no tenen dades personals; mai una de pagada. Retorna quantes n'ha
 * esborrat.
 */
export async function netejaComandesNoPagades(
  db: BaseDeDades,
  dies: number = DIES_COMANDA_NO_PAGADA,
): Promise<number> {
  const esborrades = await db
    .delete(comandes)
    .where(
      and(
        inArray(comandes.estatPagament, ["pendent", "caducat"]),
        lt(comandes.creadaEl, sql`now() - make_interval(days => ${dies})`),
      ),
    )
    .returning({ id: comandes.id });
  return esborrades.length;
}

/** Productes que la Núria ha marcat com a exhaurits. */
export async function llegeixExhaurits(db: BaseDeDades): Promise<Set<string>> {
  const files = await db.select({ productId: ramsExhaurits.productId }).from(ramsExhaurits);
  return new Set(files.map((fila) => fila.productId));
}
