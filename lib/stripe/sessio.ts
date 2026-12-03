import type Stripe from "stripe";
import type { ResumComanda } from "@/lib/comanda/preus";

/** Marge de la sessió: Stripe exigeix entre 30 min i 24 h. */
const DURADA_SESSIO_SEGONS = 60 * 60;

export interface OpcionsSessio {
  comandaId: string;
  resum: ResumComanda;
  /** Adreça pública sense barra final (`SITE_URL`). */
  urlBase: string;
  /** Segons d'època. Es passa per paràmetre perquè es pugui provar. */
  araSegons?: number;
}

/**
 * Paràmetres de la sessió de Stripe Checkout. Els imports són els que ha
 * calculat el servidor; Stripe no rep res que vingui del navegador.
 *
 * Decisions que cal verificar amb el compte de prova de la Núria:
 * - No es filtren mètodes de pagament (`allowed_payment_method_types`): la
 *   llista es gestiona al Dashboard de Stripe, on s'ha d'activar Bizum. Si
 *   Stripe n'ofereix cap altre del que s'ha acordat, es desactiva allà.
 * - `locale: "es"`: el català no és a la llista d'idiomes de Checkout.
 * - L'enviament va com una línia més: l'import ja el decideix `enviament.ts`.
 * - Només s'admeten adreces d'Espanya (Bizum només funciona amb clients a
 *   Espanya). Balears i Canàries queden pendents de decidir (`enviament.ts`).
 */
export function construeixParametresSessio({
  comandaId,
  resum,
  urlBase,
  araSegons = Math.floor(Date.now() / 1000),
}: OpcionsSessio): Stripe.Checkout.SessionCreateParams {
  const liniesProductes = resum.linies.map(
    (linia): Stripe.Checkout.SessionCreateParams.LineItem => ({
      quantity: linia.quantitat,
      price_data: {
        currency: "eur",
        unit_amount: linia.preuUnitatCents,
        product_data: { name: `${linia.nomProducte} (mida ${linia.etiquetaMida})` },
      },
    }),
  );

  const liniaEnviament: Stripe.Checkout.SessionCreateParams.LineItem[] =
    resum.importEnviamentCents > 0
      ? [
          {
            quantity: 1,
            price_data: {
              currency: "eur",
              unit_amount: resum.importEnviamentCents,
              product_data: { name: "Enviament" },
            },
          },
        ]
      : [];

  return {
    mode: "payment",
    client_reference_id: comandaId,
    line_items: [...liniesProductes, ...liniaEnviament],
    metadata: { comanda_id: comandaId },
    payment_intent_data: { metadata: { comanda_id: comandaId } },
    shipping_address_collection: { allowed_countries: ["ES"] },
    phone_number_collection: { enabled: true },
    locale: "es",
    expires_at: araSegons + DURADA_SESSIO_SEGONS,
    success_url: `${urlBase}/comanda/confirmada?comanda=${encodeURIComponent(comandaId)}`,
    cancel_url: `${urlBase}/`,
  };
}

export interface SessioPagament {
  id: string;
  url: string;
}

/**
 * Crea la sessió de pagament. La clau d'idempotència és el número de comanda:
 * si la petició es reintenta (xarxa, doble clic), Stripe retorna la mateixa
 * sessió en lloc de crear-ne una altra.
 */
export async function creaSessioPagament(
  client: Pick<Stripe, "checkout">,
  opcions: OpcionsSessio,
): Promise<SessioPagament> {
  const sessio = await client.checkout.sessions.create(
    construeixParametresSessio(opcions),
    { idempotencyKey: `checkout-${opcions.comandaId}` },
  );
  if (!sessio.url) {
    throw new Error("Stripe no ha retornat l'adreça de la sessió de pagament.");
  }
  return { id: sessio.id, url: sessio.url };
}
