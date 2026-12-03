import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

/**
 * Rutes d'autenticació de Better Auth (`/api/auth/*`). La instància es crea a
 * la primera petició perquè `next build` no necessiti les variables d'entorn.
 */
export const GET = (request: Request) => toNextJsHandler(auth()).GET(request);
export const POST = (request: Request) => toNextJsHandler(auth()).POST(request);
