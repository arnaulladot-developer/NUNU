import type Stripe from "stripe";

export class ErrorSignatura extends Error {
  constructor(missatge: string) {
    super(missatge);
    this.name = "ErrorSignatura";
  }
}

/**
 * Comprova que l'avís el signa Stripe i el converteix en un esdeveniment.
 * `cosBrut` ha de ser el text de la petició TAL COM ARRIBA: si es llegeix com a
 * JSON i es torna a serialitzar, la signatura deixa de coincidir.
 */
export function verificaEsdeveniment(
  client: Pick<Stripe, "webhooks">,
  cosBrut: string,
  signatura: string | null,
  secret: string,
): Stripe.Event {
  if (!signatura) throw new ErrorSignatura("Falta la capçalera Stripe-Signature.");
  try {
    return client.webhooks.constructEvent(cosBrut, signatura, secret);
  } catch (error) {
    throw new ErrorSignatura(
      error instanceof Error ? error.message : "Signatura no vàlida.",
    );
  }
}
