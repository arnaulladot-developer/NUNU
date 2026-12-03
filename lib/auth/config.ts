import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import type { BaseDeDades } from "@/lib/db";
import { account, rateLimit, session, user, verification } from "@/lib/db/auth-schema";

/**
 * Configuració de Better Auth per a l'accés de la propietària (ADR-021, pas 6).
 * No es crea ni llegeix l'entorn aquí: rep la base de dades i el secret per
 * paràmetre, de manera que el mateix codi serveixi per a l'aplicació
 * (`lib/auth/index.ts`), per a l'script que crea el compte i per a les proves.
 *
 * Decisions:
 * - Un sol compte i cap registre públic (`disableSignUp`): el compte es crea
 *   amb `scripts/crea-propietaria.ts`.
 * - Contrasenya de 12 caràcters o més. No hi ha bloqueig de compte a la
 *   documentació de Better Auth; la defensa és aquest llarg mínim més el límit
 *   d'intents d'entrada de sota.
 * - Límit d'intents guardat a la base de dades: una funció serverless no
 *   comparteix memòria entre instàncies.
 * - La IP del client s'agafa primer de la capçalera que posa Netlify, que un
 *   visitant no pot enviar, i només després de `x-forwarded-for`. Pendent de
 *   verificar en un desplegament real que Netlify la sobreescriu.
 */

export const SESSIO_DURADA_SEGONS = 60 * 60 * 24 * 7;
export const INTENTS_ENTRADA_PER_MINUT = 5;
export const CONTRASENYA_MINIM = 12;

export interface OpcionsAuth {
  db: BaseDeDades;
  secret: string;
  /** Adreça pública sense barra final. */
  baseURL: string;
  /** Només dins de Next.js: fa que les accions de servidor puguin posar galetes. */
  ambGaletesNext?: boolean;
}

export function construeixAuth({ db, secret, baseURL, ambGaletesNext = false }: OpcionsAuth) {
  return betterAuth({
    appName: "Nunu Flowers",
    baseURL,
    secret,
    trustedOrigins: [baseURL],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification, rateLimit },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: CONTRASENYA_MINIM,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: SESSIO_DURADA_SEGONS,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: INTENTS_ENTRADA_PER_MINUT },
      },
    },
    advanced: {
      useSecureCookies: baseURL.startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["x-nf-client-connection-ip", "x-forwarded-for"] },
    },
    // Ha de ser l'últim connector (documentació de Better Auth).
    plugins: ambGaletesNext ? [nextCookies()] : [],
  });
}

export type Auth = ReturnType<typeof construeixAuth>;
