import { llegeixExhaurits } from "@/lib/comanda/repositori";
import { baseDeDades } from "@/lib/db";

/**
 * Productes exhaurits, per a la part visual de la botiga pública. És una
 * llista curta i pública (no duu cap dada de client). La memòria cau d'uns
 * segons evita una consulta a la base de dades per cada visita; no és una
 * garantia de venda, que la fa el servidor en crear la comanda.
 *
 * Si la base de dades no respon, retorna la llista buida i no desa res a la
 * memòria cau: la botiga ha de continuar funcionant.
 */
export async function GET(): Promise<Response> {
  try {
    const exhaurits = [...(await llegeixExhaurits(baseDeDades()))].sort();
    return Response.json(
      { exhaurits },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } },
    );
  } catch (error) {
    console.error(
      "No s'ha pogut llegir la llista d'exhaurits.",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json({ exhaurits: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
