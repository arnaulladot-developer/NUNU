import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { EstatComanda } from "@/lib/data";
import type { BaseDeDades } from "@/lib/db";
import { comandaArticles, comandes } from "@/lib/db/schema";
import { FORMAT_ID_COMANDA } from "./id";

/**
 * Seguiment públic d'una comanda (ADR-021, pas 7). Qui consulta ha de saber el
 * número de comanda I el correu amb què va pagar. Només es retorna el mínim
 * per veure l'estat: ni telèfon ni adreça, que no calen per a això.
 */

export interface ComandaSeguiment {
  id: string;
  estat: EstatComanda;
  /** Moment del pagament, en format ISO. */
  pagatEl: string;
  importEnviamentCents: number;
  importTotalCents: number;
  linies: { nomProducte: string; etiquetaMida: string; quantitat: number }[];
}

export type MotiuErrorSeguiment = "no-valid" | "no-trobada" | "massa-intents" | "error";

export type ResultatSeguiment =
  | { ok: true; comanda: ComandaSeguiment }
  | { ok: false; motiu: MotiuErrorSeguiment; missatge: string };

const esquemaConsulta = z.object({
  numero: z.string().trim().toUpperCase().regex(FORMAT_ID_COMANDA),
  correu: z.string().trim().max(254).pipe(z.email()),
});

/**
 * Busca la comanda pagada amb aquest número i aquest correu. Retorna `null`
 * tant si el número no existeix com si el correu no és el de la comanda: qui
 * pregunta no pot esbrinar quins números existeixen.
 */
export async function cercaComandaSeguiment(
  db: BaseDeDades,
  numero: string,
  correu: string,
): Promise<ComandaSeguiment | null> {
  const [fila] = await db
    .select()
    .from(comandes)
    .where(
      and(
        eq(comandes.id, numero),
        eq(comandes.estatPagament, "pagat"),
        sql`lower(${comandes.correu}) = lower(${correu})`,
      ),
    );
  if (!fila) return null;

  const articles = await db
    .select()
    .from(comandaArticles)
    .where(eq(comandaArticles.comandaId, fila.id))
    .orderBy(comandaArticles.id);

  return {
    id: fila.id,
    estat: fila.estat,
    pagatEl: (fila.pagatEl ?? fila.creadaEl).toISOString(),
    importEnviamentCents: fila.importEnviamentCents,
    importTotalCents: fila.importTotalCents,
    linies: articles.map((article) => ({
      nomProducte: article.nomProducte,
      etiquetaMida: article.etiquetaMida,
      quantitat: article.quantitat,
    })),
  };
}

export interface DependenciesSeguiment {
  /** Diu si aquest visitant encara pot consultar. */
  permet: () => Promise<{ permesa: boolean }>;
  cerca: (numero: string, correu: string) => Promise<ComandaSeguiment | null>;
}

const MISSATGES: Record<MotiuErrorSeguiment, string> = {
  "no-valid":
    "Revisa el número de comanda (comença per NF- i duu 8 lletres o xifres) i el correu.",
  "no-trobada":
    "No trobem cap comanda amb aquest número i aquest correu. Comprova que siguin els de la compra. Si acabes de pagar, la confirmació pot trigar uns minuts.",
  "massa-intents": "Has fet massa consultes. Espera uns minuts i torna-ho a provar.",
  error: "No s'ha pogut consultar la comanda. Torna-ho a provar d'aquí a una estona.",
};

function error(motiu: MotiuErrorSeguiment): ResultatSeguiment {
  return { ok: false, motiu, missatge: MISSATGES[motiu] };
}

/**
 * Orquestra la consulta: valida l'entrada (sense tocar la base de dades),
 * aplica el límit per visitant i busca la comanda. No retorna mai detalls
 * interns; si alguna cosa falla ho registra i diu un missatge genèric.
 */
export async function consultaSeguiment(
  entrada: unknown,
  { permet, cerca }: DependenciesSeguiment,
): Promise<ResultatSeguiment> {
  const analitzada = esquemaConsulta.safeParse(entrada);
  if (!analitzada.success) return error("no-valid");

  try {
    if (!(await permet()).permesa) return error("massa-intents");
    const comanda = await cerca(analitzada.data.numero, analitzada.data.correu);
    return comanda ? { ok: true, comanda } : error("no-trobada");
  } catch (excepcio) {
    console.error(
      "Seguiment: no s'ha pogut consultar la comanda.",
      excepcio instanceof Error ? excepcio.message : String(excepcio),
    );
    return error("error");
  }
}
