import { creaSessioPagament } from "@/lib/stripe/sessio";
import { stripe } from "@/lib/stripe/client";
import { iniciaCheckout } from "@/lib/comanda/checkout";
import {
  assignaSessioStripe,
  creaComandaPendent,
  llegeixExhaurits,
  marcaComandaCaducada,
  netejaComandesNoPagades,
} from "@/lib/comanda/repositori";
import { baseDeDades } from "@/lib/db";
import { entornPagaments } from "@/lib/env";
import { limitaVisitant } from "@/lib/limit";

/**
 * Pas de la cistella al pagament (ADR-021, pas 3). Rep la cistella, recalcula
 * els imports al servidor i retorna l'adreça de Stripe Checkout on ha d'anar el
 * client. No rep ni accepta cap preu del navegador.
 *
 * Cada petició vàlida crea una fila i una sessió de Stripe, així que hi ha un
 * límit per visitant: 10 peticions cada 10 minuts (`lib/limit`).
 */
const LIMIT = { maxim: 10, finestraSegons: 600 };

export async function POST(request: Request): Promise<Response> {
  let entorn;
  try {
    entorn = entornPagaments();
  } catch (error) {
    console.error(
      "Checkout: configuració de pagaments incompleta.",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json(
      { error: "El pagament no està disponible ara mateix. Torna-ho a provar més tard." },
      { status: 503 },
    );
  }

  // Un formulari d'un altre lloc no pot fer enviar la cistella en nom del
  // client: el navegador envia `Origin` i ha de ser el nostre.
  const origen = request.headers.get("origin");
  if (origen !== null && origen !== new URL(entorn.SITE_URL).origin) {
    return Response.json({ error: "Petició no permesa." }, { status: 403 });
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ error: "La petició ha de ser JSON." }, { status: 415 });
  }

  try {
    const limit = await limitaVisitant("checkout", request.headers, LIMIT);
    if (!limit.permesa) {
      return Response.json(
        { error: "Has fet massa intents. Espera uns minuts i torna-ho a provar." },
        { status: 429, headers: { "Retry-After": String(limit.reintentarEnSegons) } },
      );
    }
  } catch (error) {
    console.error(
      "Checkout: no s'ha pogut aplicar el límit de peticions.",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json(
      { error: "El pagament no està disponible ara mateix. Torna-ho a provar més tard." },
      { status: 503 },
    );
  }

  let cos: unknown;
  try {
    cos = await request.json();
  } catch {
    return Response.json({ error: "La petició no és un JSON vàlid." }, { status: 400 });
  }

  // La neteja és de manteniment: si falla, el client no ha de notar-ho.
  try {
    await netejaComandesNoPagades(baseDeDades());
  } catch (error) {
    console.error(
      "Checkout: no s'han pogut netejar les comandes antigues.",
      error instanceof Error ? error.message : String(error),
    );
  }

  const resultat = await iniciaCheckout(cos, {
    llegeixExhaurits: () => llegeixExhaurits(baseDeDades()),
    creaComandaPendent: (resum) => creaComandaPendent(baseDeDades(), resum),
    creaSessioPagament: (comandaId, resum) =>
      creaSessioPagament(stripe(), { comandaId, resum, urlBase: entorn.SITE_URL }),
    assignaSessioStripe: (comandaId, sessioId) =>
      assignaSessioStripe(baseDeDades(), comandaId, sessioId),
    marcaComandaCaducada: (comandaId) => marcaComandaCaducada(baseDeDades(), comandaId),
  });

  return resultat.ok
    ? Response.json({ url: resultat.url })
    : Response.json({ error: resultat.missatge }, { status: resultat.estat });
}
