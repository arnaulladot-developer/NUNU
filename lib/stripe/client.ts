import "server-only";
import Stripe from "stripe";
import { entornPagaments } from "@/lib/env";

const global = globalThis as typeof globalThis & { __nunuStripe?: Stripe };

/**
 * Client de Stripe. Es crea la primera vegada que es demana, no en importar el
 * mòdul, perquè `next build` no necessiti la clau.
 *
 * No es fixa `apiVersion`: l'SDK ja duu la versió de l'API amb què s'ha
 * provat. Els reintents de xarxa són segurs perquè la creació de la sessió
 * duu clau d'idempotència (vegeu `sessio.ts`). El temps màxim és curt perquè
 * una funció serverless no pot esperar els 80 s per defecte de l'SDK.
 */
export function stripe(): Stripe {
  global.__nunuStripe ??= new Stripe(entornPagaments().STRIPE_SECRET_KEY, {
    maxNetworkRetries: 1,
    timeout: 8_000,
    appInfo: { name: "nunu-flowers-web" },
  });
  return global.__nunuStripe;
}
