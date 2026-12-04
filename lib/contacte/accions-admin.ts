import { z } from "zod";
import type { ResultatAccio } from "@/lib/comanda/accions-admin";
import type { BaseDeDades } from "@/lib/db";
import { ESTATS_SOLLICITUD } from "@/lib/db/schema";
import { canviaEstatSollicitud, esborraSollicitud } from "./repositori";

/**
 * Validació i execució de les accions del panell sobre les sol·licituds. Les
 * accions de servidor (`app/admin/actions.ts`) comproven la sessió i després
 * criden aquí, que no es fia de res del que ha enviat el navegador.
 */

const esquemaId = z.number().int().positive().max(2_147_483_647);

const esquemaEstat = z.object({ id: esquemaId, estat: z.enum(ESTATS_SOLLICITUD) });
const esquemaEsborra = z.object({ id: esquemaId });

const ENTRADA_NO_VALIDA: ResultatAccio = {
  ok: false,
  missatge: "Aquesta petició no és vàlida. Recarrega la pàgina i torna-ho a provar.",
};

export async function executaEstatSollicitud(
  db: BaseDeDades,
  entrada: unknown,
): Promise<ResultatAccio> {
  const analitzat = esquemaEstat.safeParse(entrada);
  if (!analitzat.success) return ENTRADA_NO_VALIDA;
  const canviada = await canviaEstatSollicitud(db, analitzat.data.id, analitzat.data.estat);
  return canviada ? { ok: true } : { ok: false, missatge: "No trobem aquesta sol·licitud." };
}

export async function executaEsborraSollicitud(
  db: BaseDeDades,
  entrada: unknown,
): Promise<ResultatAccio> {
  const analitzat = esquemaEsborra.safeParse(entrada);
  if (!analitzat.success) return ENTRADA_NO_VALIDA;
  const esborrada = await esborraSollicitud(db, analitzat.data.id);
  return esborrada
    ? { ok: true }
    : {
        ok: false,
        missatge: "Només es poden esborrar sol·licituds ja gestionades. Marca-la com a gestionada primer.",
      };
}
