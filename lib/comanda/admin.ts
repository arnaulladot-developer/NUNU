import { desc, eq, inArray, and } from "drizzle-orm";
import type { EstatComanda } from "@/lib/data";
import type { BaseDeDades } from "@/lib/db";
import { comandaArticles, comandes, ramsExhaurits } from "@/lib/db/schema";

/**
 * Consultes i canvis del panell de la propietària (ADR-021, pas 6). Rep la
 * base de dades per paràmetre, com `repositori.ts`. No comprova qui les crida:
 * ho fan les accions de servidor (`app/admin/actions.ts`) i les pàgines abans
 * d'arribar aquí.
 */

export interface LiniaComandaAdmin {
  productId: string;
  nomProducte: string;
  etiquetaMida: string;
  quantitat: number;
  preuUnitatCents: number;
  comentari: string;
}

export interface ComandaAdmin {
  id: string;
  /** Moment del pagament, en format ISO: es formata al navegador. */
  pagatEl: string;
  estat: EstatComanda;
  client: string;
  correu: string;
  telefon: string;
  adreca: string;
  importProductesCents: number;
  importEnviamentCents: number;
  importTotalCents: number;
  linies: LiniaComandaAdmin[];
}

/**
 * Comandes pagades, les més recents primer. Les pendents i les caducades no hi
 * surten: encara no hi ha res a preparar, i no duen dades del client.
 */
export async function llistaComandesPagades(db: BaseDeDades): Promise<ComandaAdmin[]> {
  const files = await db
    .select()
    .from(comandes)
    .where(eq(comandes.estatPagament, "pagat"))
    .orderBy(desc(comandes.pagatEl), desc(comandes.id));
  if (files.length === 0) return [];

  const articles = await db
    .select()
    .from(comandaArticles)
    .where(
      inArray(
        comandaArticles.comandaId,
        files.map((fila) => fila.id),
      ),
    )
    .orderBy(comandaArticles.id);

  return files.map((fila) => ({
    id: fila.id,
    // La restricció `comandes_dades_client_ck` garanteix que una comanda
    // pagada té aquestes dades i la data del pagament; el `??` només
    // satisfà el tipus i mai no s'hi arriba.
    pagatEl: (fila.pagatEl ?? fila.creadaEl).toISOString(),
    estat: fila.estat,
    client: fila.client ?? "",
    correu: fila.correu ?? "",
    telefon: fila.telefon ?? "",
    adreca: fila.adreca ?? "",
    importProductesCents: fila.importProductesCents,
    importEnviamentCents: fila.importEnviamentCents,
    importTotalCents: fila.importTotalCents,
    linies: articles
      .filter((article) => article.comandaId === fila.id)
      .map((article) => ({
        productId: article.productId,
        nomProducte: article.nomProducte,
        etiquetaMida: article.etiquetaMida,
        quantitat: article.quantitat,
        preuUnitatCents: article.preuUnitatCents,
        comentari: article.comentari,
      })),
  }));
}

/**
 * Canvia l'estat de preparació d'una comanda pagada. Retorna `false` si la
 * comanda no existeix o encara no està pagada.
 */
export async function canviaEstatComanda(
  db: BaseDeDades,
  comandaId: string,
  estat: EstatComanda,
): Promise<boolean> {
  const afectades = await db
    .update(comandes)
    .set({ estat })
    .where(and(eq(comandes.id, comandaId), eq(comandes.estatPagament, "pagat")))
    .returning({ id: comandes.id });
  return afectades.length > 0;
}

/** Marca o desmarca un producte com a exhaurit. Repetir l'operació no té cap efecte. */
export async function estableixExhaurit(
  db: BaseDeDades,
  productId: string,
  exhaurit: boolean,
): Promise<void> {
  if (exhaurit) {
    await db.insert(ramsExhaurits).values({ productId }).onConflictDoNothing();
  } else {
    await db.delete(ramsExhaurits).where(eq(ramsExhaurits.productId, productId));
  }
}
