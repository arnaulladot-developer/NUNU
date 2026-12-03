import { z } from "zod";

/**
 * Variables d'entorn del servidor, validades amb Zod (ADR-021,
 * nunu-arquitectura-produccio.md).
 *
 * Es validen quan es demanen (`entornServidor()`), no en importar el mòdul:
 * si es validessin a l'import, `next build` fallaria en un host on encara no
 * s'han posat les claus, tot i que les pàgines estàtiques no les necessiten.
 *
 * Els missatges d'error diuen quina variable falla i per què, però no en
 * repeteixen mai el valor: una cadena de connexió duu la contrasenya i no ha
 * d'acabar als registres.
 *
 * Cada funcionalitat té el seu conjunt de variables i la seva funció
 * (`entornServidor`, `entornPagaments`): així, una base de dades sense Stripe
 * configurat no falla fins que algú demana un pagament.
 *
 * Punt d'extensió: les claus de Resend i el secret de Better Auth s'afegeixen
 * aquí, en el seu propi conjunt, quan es construeixin els passos que les fan
 * servir.
 */

/**
 * L'adreça agrupada de Neon duu `-pooler` a la primera part del nom.
 * Zod executa aquesta comprovació encara que la validació d'URL ja hagi
 * fallat; si no és una URL, ja s'ha denunciat i aquí no hi ha res a dir.
 */
function esAdrecaAgrupadaOForaDeNeon(valor: string): boolean {
  if (!URL.canParse(valor)) return true;
  const { hostname } = new URL(valor);
  if (!hostname.endsWith(".neon.tech")) return true;
  return hostname.split(".")[0]?.endsWith("-pooler") === true;
}

const esquemaServidor = z.object({
  DATABASE_URL: z
    .url({
      protocol: /^postgres(ql)?$/,
      error: (problema) =>
        problema.input === undefined
          ? "Falta la variable. Ha de ser la cadena de connexió agrupada de Neon."
          : "No és una adreça postgres:// o postgresql:// vàlida.",
    })
    .refine(esAdrecaAgrupadaOForaDeNeon, {
      error:
        "És l'adreça directa de Neon. L'aplicació ha d'usar l'adreça agrupada (el nom del servidor duu «-pooler»); la directa és només per a les migracions (DATABASE_URL_UNPOOLED).",
    }),
});

/**
 * Variables del pagament amb Stripe. `SITE_URL` és obligatòria aquí i no cau a
 * cap adreça per defecte: Stripe redirigeix el client a aquesta adreça en
 * acabar, i enviar-lo a un lloc equivocat en silenci costaria vendes.
 */
const esquemaPagaments = z.object({
  STRIPE_SECRET_KEY: z
    .string({ error: "Falta la clau secreta de Stripe (sk_test_… en mode de prova)." })
    .regex(/^(sk|rk)_(test|live)_/, {
      error: "No sembla una clau secreta de Stripe: ha de començar per sk_test_ o sk_live_.",
    }),
  STRIPE_WEBHOOK_SECRET: z
    .string({ error: "Falta el secret de signatura del webhook de Stripe (whsec_…)." })
    .startsWith("whsec_", { error: "El secret del webhook ha de començar per whsec_." }),
  SITE_URL: z
    .url({
      protocol: /^https?$/,
      error: "Falta l'adreça pública de la web (https://…), sense barra final.",
    })
    .transform((adreca) => adreca.replace(/\/+$/, "")),
});

export type EntornServidor = z.infer<typeof esquemaServidor>;
export type EntornPagaments = z.infer<typeof esquemaPagaments>;

export class ErrorEntorn extends Error {
  constructor(missatge: string) {
    super(missatge);
    this.name = "ErrorEntorn";
  }
}

type Font = Readonly<Record<string, string | undefined>>;

function valida<T extends z.ZodType>(esquema: T, font: Font): z.infer<T> {
  const resultat = esquema.safeParse(font);
  if (resultat.success) return resultat.data;

  const detalls = resultat.error.issues
    .map((problema) => `- ${problema.path.join(".")}: ${problema.message}`)
    .join("\n");
  throw new ErrorEntorn(
    `La configuració d'entorn no és vàlida:\n${detalls}\nRevisa les variables a .env.local o al panell del host.`,
  );
}

/** Valida un conjunt de variables. Separada de `process.env` perquè es pugui provar. */
export function llegeixEntorn(font: Font): EntornServidor {
  return valida(esquemaServidor, font);
}

export function llegeixEntornPagaments(font: Font): EntornPagaments {
  return valida(esquemaPagaments, font);
}

let memoitzat: EntornServidor | undefined;
let memoitzatPagaments: EntornPagaments | undefined;

export function entornServidor(): EntornServidor {
  memoitzat ??= llegeixEntorn(process.env);
  return memoitzat;
}

export function entornPagaments(): EntornPagaments {
  memoitzatPagaments ??= llegeixEntornPagaments(process.env);
  return memoitzatPagaments;
}
