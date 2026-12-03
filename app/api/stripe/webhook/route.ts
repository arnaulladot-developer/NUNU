import { processaEsdeveniment } from "@/lib/comanda/pagament";
import { baseDeDades } from "@/lib/db";
import { entornPagaments } from "@/lib/env";
import { stripe } from "@/lib/stripe/client";
import { ErrorSignatura, verificaEsdeveniment } from "@/lib/stripe/webhook";

/**
 * Receptor dels avisos de Stripe (ADR-021, pas 4). Stripe hi fa POST quan un
 * pagament es confirma, caduca o falla. No porta cap sessió ni galeta: l'únic
 * que acredita que l'avís és de Stripe és la signatura, i per això el cos es
 * llegeix com a text cru abans de res.
 *
 * Respostes: 2xx = rebut (Stripe no el reintenta); 400 = signatura no vàlida;
 * 500 = no s'ha pogut aplicar i Stripe el reintentarà durant dies.
 */
export async function POST(request: Request): Promise<Response> {
  let entorn;
  try {
    entorn = entornPagaments();
  } catch (error) {
    console.error(
      "Webhook de Stripe: configuració de pagaments incompleta.",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json({ error: "Webhook no configurat." }, { status: 503 });
  }

  const cosBrut = await request.text();

  let esdeveniment;
  try {
    esdeveniment = verificaEsdeveniment(
      stripe(),
      cosBrut,
      request.headers.get("stripe-signature"),
      entorn.STRIPE_WEBHOOK_SECRET,
    );
  } catch (error) {
    if (error instanceof ErrorSignatura) {
      return Response.json({ error: "Signatura no vàlida." }, { status: 400 });
    }
    throw error;
  }

  try {
    const resultat = await processaEsdeveniment(baseDeDades(), esdeveniment);
    // Els resultats que demanen mirar-hi a mà (pagament fallit, avís d'una
    // comanda desconeguda) queden al registre; la resta és tràfic normal.
    if (
      resultat.tipus === "pagament-fallit" ||
      (resultat.tipus === "sense-efecte" && resultat.motiu === "comanda-desconeguda")
    ) {
      console.warn(`Webhook de Stripe ${esdeveniment.id} (${esdeveniment.type}):`, resultat);
    }
    return Response.json({ rebut: true, resultat: resultat.tipus });
  } catch (error) {
    console.error(
      `Webhook de Stripe: no s'ha pogut aplicar ${esdeveniment.id} (${esdeveniment.type}).`,
      error instanceof Error ? error.message : String(error),
    );
    return Response.json({ error: "No s'ha pogut processar l'avís." }, { status: 500 });
  }
}
