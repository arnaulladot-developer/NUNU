import "server-only";
import { baseDeDades } from "@/lib/db";
import { entornAutenticacio } from "@/lib/env";
import { construeixAuth, type Auth } from "./config";

const global = globalThis as typeof globalThis & { __nunuAuth?: Auth };

/**
 * Instància de Better Auth de l'aplicació. Es crea la primera vegada que es
 * demana, no en importar el mòdul, perquè `next build` no necessiti el secret.
 */
export function auth(): Auth {
  if (!global.__nunuAuth) {
    const { BETTER_AUTH_SECRET, SITE_URL } = entornAutenticacio();
    global.__nunuAuth = construeixAuth({
      db: baseDeDades(),
      secret: BETTER_AUTH_SECRET,
      baseURL: SITE_URL,
      ambGaletesNext: true,
    });
  }
  return global.__nunuAuth;
}
