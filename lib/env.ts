import { z } from "zod";
import { CONTACTE } from "@/lib/data";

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
 * Les claus de Resend (correu) tenen el seu propi conjunt: `entornCorreu()`.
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

/**
 * Variables de l'accés de la propietària (Better Auth). El secret signa les
 * galetes de sessió: si es filtra, qualsevol pot fabricar una sessió. Per això
 * s'exigeix llarg i no es repeteix mai en un error.
 */
const esquemaAutenticacio = z.object({
  BETTER_AUTH_SECRET: z
    .string({ error: "Falta el secret de les sessions. Genera'l amb: openssl rand -base64 32" })
    .min(32, { error: "El secret de les sessions ha de tenir 32 caràcters o més." }),
  SITE_URL: esquemaPagaments.shape.SITE_URL,
});

/**
 * Variables del correu (Resend). Sense domini propi, Resend només deixa enviar
 * des d'`onboarding@resend.dev` i només cap a l'adreça amb què s'ha registrat
 * el compte de Resend: per això el compte s'ha de crear amb el correu de la
 * Núria, que és també on arriben els missatges del formulari. Quan hi hagi
 * domini verificat, només cal canviar `CORREU_REMITENT`.
 */
const esquemaCorreu = z.object({
  RESEND_API_KEY: z
    .string({ error: "Falta la clau d'API de Resend (re_…)." })
    .startsWith("re_", { error: "La clau de Resend ha de començar per re_." }),
  CORREU_REMITENT: z.string().min(3).default("Nunu Flowers <onboarding@resend.dev>"),
  CORREU_DESTINATARI: z
    .email({ error: "L'adreça on arriben els missatges del formulari no és vàlida." })
    .default(CONTACTE.correu),
});

export type EntornServidor = z.infer<typeof esquemaServidor>;
export type EntornPagaments = z.infer<typeof esquemaPagaments>;
export type EntornAutenticacio = z.infer<typeof esquemaAutenticacio>;
export type EntornCorreu = z.infer<typeof esquemaCorreu>;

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

export function llegeixEntornAutenticacio(font: Font): EntornAutenticacio {
  return valida(esquemaAutenticacio, font);
}

export function llegeixEntornCorreu(font: Font): EntornCorreu {
  return valida(esquemaCorreu, font);
}

let memoitzat: EntornServidor | undefined;
let memoitzatPagaments: EntornPagaments | undefined;
let memoitzatAutenticacio: EntornAutenticacio | undefined;
let memoitzatCorreu: EntornCorreu | undefined;

export function entornServidor(): EntornServidor {
  memoitzat ??= llegeixEntorn(process.env);
  return memoitzat;
}

export function entornPagaments(): EntornPagaments {
  memoitzatPagaments ??= llegeixEntornPagaments(process.env);
  return memoitzatPagaments;
}

export function entornAutenticacio(): EntornAutenticacio {
  memoitzatAutenticacio ??= llegeixEntornAutenticacio(process.env);
  return memoitzatAutenticacio;
}

export function entornCorreu(): EntornCorreu {
  memoitzatCorreu ??= llegeixEntornCorreu(process.env);
  return memoitzatCorreu;
}
