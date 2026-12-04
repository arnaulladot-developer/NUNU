import { z } from "zod";

/**
 * Formulari de contacte per a encàrrecs a mida: valida el que arriba del
 * navegador, el desa i, si hi ha correu configurat, n'avisa la Núria. Rep el
 * límit, el desat i l'avís per paràmetre, com `seguiment.ts`, per poder-lo
 * provar sense base de dades ni xarxa.
 */

export const TIPUS_ACTE = ["Casament", "Esdeveniment d'empresa", "Decoració", "Altres"] as const;

const esquemaContacte = z.object({
  tipus: z.enum(TIPUS_ACTE, { error: "Tria el tipus d'acte." }),
  data: z.union([z.literal(""), z.iso.date({ error: "La data no és vàlida." })]).default(""),
  lloc: z.string().trim().max(120, "El lloc és massa llarg: fes-lo de 120 caràcters o menys.").default(""),
  detalls: z
    .string()
    .trim()
    .max(2_000, "El text és massa llarg: fes-lo de 2.000 caràcters o menys.")
    .default(""),
  correu: z
    .string({ error: "Escriu el teu correu perquè la Núria et pugui respondre." })
    .trim()
    .max(200, "El correu és massa llarg.")
    .pipe(z.email("Escriu un correu vàlid, com nom@exemple.cat.")),
  /** Camp amagat: una persona no el veu i no l'omple; un robot sí. */
  web: z.string().default(""),
});

export type DadesContacte = z.infer<typeof esquemaContacte>;

export interface MissatgeContacte {
  assumpte: string;
  text: string;
  respondreA: string;
}

export function componMissatge(dades: DadesContacte): MissatgeContacte {
  const linies = [
    "Nova sol·licitud des de la web de Nunu Flowers. També la tens al panell, a «Sol·licituds».",
    "",
    `Tipus d'acte: ${dades.tipus}`,
    `Data prevista: ${dades.data || "no l'ha indicada"}`,
    `Lloc: ${dades.lloc || "no l'ha indicat"}`,
    `Correu del client: ${dades.correu}`,
    "",
    "Detalls:",
    dades.detalls || "(no n'ha afegit cap)",
    "",
    "Pots respondre aquest correu: la resposta arriba directament al client.",
  ];
  return {
    assumpte: `Sol·licitud de ${dades.tipus.toLowerCase()} des de la web`,
    text: linies.join("\n"),
    respondreA: dades.correu,
  };
}

export type MotiuErrorContacte = "no-valid" | "massa-intents" | "error";

export type ResultatContacte =
  | { ok: true }
  | { ok: false; motiu: MotiuErrorContacte; missatge: string };

const MISSATGES: Record<Exclude<MotiuErrorContacte, "no-valid">, string> = {
  "massa-intents": "Has enviat massa missatges. Espera una estona i torna-ho a provar.",
  error:
    "No s'ha pogut enviar el missatge. Torna-ho a provar d'aquí a una estona o escriu-nos per WhatsApp.",
};

export interface DependenciesContacte {
  /** Diu si aquest visitant encara pot enviar. */
  permet: () => Promise<{ permesa: boolean }>;
  /** Desa la sol·licitud. Si falla, el client ho veu: no s'ha rebut res. */
  desa: (dades: DadesContacte) => Promise<void>;
  /**
   * Avisa la Núria per correu. És opcional i secundari: la sol·licitud ja és
   * desada i visible al panell, així que si falla només es registra.
   */
  avisa?: (missatge: MissatgeContacte) => Promise<void>;
}

/**
 * Valida, aplica el límit, desa i avisa. Mai retorna detalls interns: si
 * alguna cosa falla, ho registra (sense el contingut del missatge) i diu un
 * missatge genèric amb una sortida alternativa.
 */
export async function processaContacte(
  entrada: unknown,
  { permet, desa, avisa }: DependenciesContacte,
): Promise<ResultatContacte> {
  const analitzada = esquemaContacte.safeParse(entrada);
  if (!analitzada.success) {
    return {
      ok: false,
      motiu: "no-valid",
      missatge: analitzada.error.issues[0]?.message ?? "Revisa les dades del formulari.",
    };
  }

  // Un robot que omple el camp amagat rep un «correcte» i no s'envia res:
  // així no sap que l'han detectat.
  if (analitzada.data.web !== "") return { ok: true };

  try {
    if (!(await permet()).permesa) {
      return { ok: false, motiu: "massa-intents", missatge: MISSATGES["massa-intents"] };
    }
    await desa(analitzada.data);
  } catch (excepcio) {
    console.error(
      "Contacte: no s'ha pogut desar la sol·licitud.",
      excepcio instanceof Error ? excepcio.message : String(excepcio),
    );
    return { ok: false, motiu: "error", missatge: MISSATGES.error };
  }

  try {
    await avisa?.(componMissatge(analitzada.data));
  } catch (excepcio) {
    console.error(
      "Contacte: la sol·licitud és desada però no s'ha pogut avisar per correu.",
      excepcio instanceof Error ? excepcio.message : String(excepcio),
    );
  }
  return { ok: true };
}
