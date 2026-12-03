import { z } from "zod";
import { ESTATS_COMANDA, PRODUCTES } from "@/lib/data";
import type { BaseDeDades } from "@/lib/db";
import { canviaEstatComanda, estableixExhaurit } from "./admin";
import { FORMAT_ID_COMANDA } from "./id";

/**
 * Validació i execució de les accions del panell. Les accions de servidor
 * (`app/admin/actions.ts`) comproven la sessió i després criden aquí, que no
 * es fia de res del que ha enviat el navegador.
 */

export type ResultatAccio = { ok: true } | { ok: false; missatge: string };

const esquemaEstat = z.object({
  comandaId: z.string().regex(FORMAT_ID_COMANDA),
  estat: z.enum(ESTATS_COMANDA),
});

const esquemaExhaurit = z.object({
  productId: z.string().refine((id) => PRODUCTES.some((producte) => producte.id === id)),
  exhaurit: z.boolean(),
});

const ENTRADA_NO_VALIDA: ResultatAccio = {
  ok: false,
  missatge: "Aquesta petició no és vàlida. Recarrega la pàgina i torna-ho a provar.",
};

export async function executaCanviEstat(
  db: BaseDeDades,
  entrada: unknown,
): Promise<ResultatAccio> {
  const analitzat = esquemaEstat.safeParse(entrada);
  if (!analitzat.success) return ENTRADA_NO_VALIDA;
  const canviada = await canviaEstatComanda(db, analitzat.data.comandaId, analitzat.data.estat);
  return canviada
    ? { ok: true }
    : { ok: false, missatge: "No trobem aquesta comanda o encara no està pagada." };
}

export async function executaExhaurit(
  db: BaseDeDades,
  entrada: unknown,
): Promise<ResultatAccio> {
  const analitzat = esquemaExhaurit.safeParse(entrada);
  if (!analitzat.success) return ENTRADA_NO_VALIDA;
  await estableixExhaurit(db, analitzat.data.productId, analitzat.data.exhaurit);
  return { ok: true };
}
