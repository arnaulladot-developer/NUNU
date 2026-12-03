import { and, eq, inArray } from "drizzle-orm";
import type Stripe from "stripe";
import type { BaseDeDades } from "@/lib/db";
import { comandes, stripeEsdeveniments } from "@/lib/db/schema";

/**
 * Processament dels avisos de Stripe (ADR-021, pas 4). És l'únic lloc que
 * marca una comanda com a pagada: el navegador del client no hi té cap paper,
 * ni tan sols quan torna a la pàgina de confirmació.
 *
 * Rep la base de dades per paràmetre, com `repositori.ts`, perquè es pugui
 * provar contra un Postgres local sense tocar l'entorn.
 */

/** Avís que no es pot aplicar a la comanda i que algú ha de mirar a mà. */
export class ErrorPagament extends Error {
  constructor(missatge: string) {
    super(missatge);
    this.name = "ErrorPagament";
  }
}

export interface DadesClient {
  client: string;
  correu: string;
  telefon: string;
  adreca: string;
}

export type ResultatEsdeveniment =
  /** Stripe ja havia enviat aquest avís; no s'ha tocat res. */
  | { tipus: "duplicat" }
  /** Avís d'un tipus que no ens afecta. */
  | { tipus: "ignorat" }
  /** Avís d'una comanda que no existeix o que ja no admet el canvi. */
  | { tipus: "sense-efecte"; motiu: "comanda-desconeguda" | "estat-final"; comandaId: string | null }
  | { tipus: "pagada"; comandaId: string }
  | { tipus: "caducada"; comandaId: string }
  /** Pagament asíncron (p. ex. Bizum) encara per confirmar. */
  | { tipus: "pagament-pendent"; comandaId: string }
  | { tipus: "pagament-fallit"; comandaId: string };

/**
 * Adreça d'enviament en una sola línia. El destinatari només s'hi afegeix si
 * no és qui paga: serveix per al paquet, no per a la factura.
 */
export function formataAdreca(
  destinatari: string,
  adreca: Stripe.Address,
  pagador: string,
): string {
  const carrer = [adreca.line1, adreca.line2].filter(Boolean).join(", ");
  const poblacio = [adreca.postal_code, adreca.city].filter(Boolean).join(" ");
  const parts = [carrer, poblacio, adreca.state, adreca.country].filter(Boolean);
  const mateixaPersona = destinatari.trim().toLowerCase() === pagador.trim().toLowerCase();
  return mateixaPersona ? parts.join(", ") : `${destinatari} — ${parts.join(", ")}`;
}

function textNoBuit(valor: string | null | undefined): string | null {
  const net = valor?.trim();
  return net ? net : null;
}

/**
 * Dades que el client ha escrit a Stripe Checkout, llestes per desar a la
 * comanda. Una comanda pagada les necessita totes per poder-se preparar i
 * enviar; si en falta alguna es llança un error en lloc de desar res a mitges.
 */
export function extreuDadesClient(sessio: Stripe.Checkout.Session): DadesClient {
  const detalls = sessio.customer_details;
  const enviament = sessio.collected_information?.shipping_details ?? null;

  const client = textNoBuit(detalls?.name) ?? textNoBuit(enviament?.name);
  const correu = textNoBuit(detalls?.email);
  const telefon = textNoBuit(detalls?.phone);
  const adrecaStripe = enviament?.address ?? detalls?.address ?? null;
  const destinatari = textNoBuit(enviament?.name) ?? client;

  const absents = [
    !client && "nom",
    !correu && "correu",
    !telefon && "telèfon",
    !adrecaStripe && "adreça",
  ].filter(Boolean);
  if (!client || !correu || !telefon || !adrecaStripe || !destinatari) {
    throw new ErrorPagament(
      `La sessió ${sessio.id} no porta les dades del client: ${absents.join(", ")}.`,
    );
  }

  return {
    client,
    correu,
    telefon,
    adreca: formataAdreca(destinatari, adrecaStripe, client),
  };
}

function idPagament(sessio: Stripe.Checkout.Session): string | null {
  const { payment_intent: intent } = sessio;
  return typeof intent === "string" ? intent : (intent?.id ?? null);
}

type Transaccio = Parameters<Parameters<BaseDeDades["transaction"]>[0]>[0];

async function registraPagament(
  tx: Transaccio,
  sessio: Stripe.Checkout.Session,
): Promise<ResultatEsdeveniment> {
  const comandaId = sessio.client_reference_id;
  if (!comandaId) {
    return { tipus: "sense-efecte", motiu: "comanda-desconeguda", comandaId: null };
  }

  const [comanda] = await tx.select().from(comandes).where(eq(comandes.id, comandaId));
  if (!comanda) {
    return { tipus: "sense-efecte", motiu: "comanda-desconeguda", comandaId };
  }
  // Una comanda caducada sí que accepta el pagament: el client pot haver
  // pagat just quan la sessió expirava, i els diners ja són al compte.
  if (comanda.estatPagament === "pagat" || comanda.estatPagament === "reemborsat") {
    return { tipus: "sense-efecte", motiu: "estat-final", comandaId };
  }

  // Doble comprovació: l'import cobrat ha de ser el que va calcular el
  // servidor. Si no, no es dóna la comanda per pagada.
  if (sessio.amount_total !== comanda.importTotalCents || sessio.currency !== "eur") {
    throw new ErrorPagament(
      `La sessió ${sessio.id} ha cobrat ${sessio.amount_total} ${sessio.currency}, ` +
        `i la comanda ${comandaId} esperava ${comanda.importTotalCents} eur (cèntims).`,
    );
  }

  await tx
    .update(comandes)
    .set({
      estatPagament: "pagat",
      pagatEl: new Date(),
      stripeSessioId: sessio.id,
      stripePagamentId: idPagament(sessio),
      ...extreuDadesClient(sessio),
    })
    .where(
      and(
        eq(comandes.id, comandaId),
        inArray(comandes.estatPagament, ["pendent", "caducat"]),
      ),
    );
  return { tipus: "pagada", comandaId };
}

async function registraCaducitat(
  tx: Transaccio,
  sessio: Stripe.Checkout.Session,
): Promise<ResultatEsdeveniment> {
  const comandaId = sessio.client_reference_id;
  if (!comandaId) {
    return { tipus: "sense-efecte", motiu: "comanda-desconeguda", comandaId: null };
  }
  const afectades = await tx
    .update(comandes)
    .set({ estatPagament: "caducat" })
    .where(and(eq(comandes.id, comandaId), eq(comandes.estatPagament, "pendent")))
    .returning({ id: comandes.id });
  return afectades.length > 0
    ? { tipus: "caducada", comandaId }
    : { tipus: "sense-efecte", motiu: "estat-final", comandaId };
}

/**
 * Aplica un avís de Stripe ja verificat. Tot es fa en una transacció: el
 * registre de l'avís i el canvi a la comanda s'escriuen junts, o no
 * s'escriu res i Stripe el reintenta. Si l'avís ja s'havia rebut, la
 * inserció xoca amb la clau primària i no es torna a processar.
 *
 * Si Stripe en reenvia dos de simultanis, el segon espera que el primer
 * acabi i després els veu com a duplicat.
 */
export async function processaEsdeveniment(
  db: BaseDeDades,
  esdeveniment: Stripe.Event,
): Promise<ResultatEsdeveniment> {
  return db.transaction(async (tx) => {
    const nous = await tx
      .insert(stripeEsdeveniments)
      .values({ id: esdeveniment.id, tipus: esdeveniment.type })
      .onConflictDoNothing()
      .returning({ id: stripeEsdeveniments.id });
    if (nous.length === 0) return { tipus: "duplicat" };

    switch (esdeveniment.type) {
      case "checkout.session.completed": {
        const sessio = esdeveniment.data.object;
        if (sessio.payment_status === "paid") return registraPagament(tx, sessio);
        // Bizum i altres mètodes asíncrons: la sessió es completa abans que
        // arribin els diners. La comanda es queda pendent fins a
        // `async_payment_succeeded`.
        return sessio.client_reference_id
          ? { tipus: "pagament-pendent", comandaId: sessio.client_reference_id }
          : { tipus: "ignorat" };
      }
      case "checkout.session.async_payment_succeeded":
        return registraPagament(tx, esdeveniment.data.object);
      case "checkout.session.async_payment_failed": {
        const { client_reference_id: comandaId } = esdeveniment.data.object;
        return comandaId ? { tipus: "pagament-fallit", comandaId } : { tipus: "ignorat" };
      }
      case "checkout.session.expired":
        return registraCaducitat(tx, esdeveniment.data.object);
      default:
        return { tipus: "ignorat" };
    }
  });
}
