import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { ErrorSignatura, verificaEsdeveniment } from "./webhook";

// Client només per verificar signatures: no fa cap petició de xarxa.
const client = new Stripe("sk_test_clau_de_prova_sense_xarxa");
const SECRET = "whsec_secret_de_prova";
const cos = JSON.stringify({
  id: "evt_1",
  object: "event",
  type: "checkout.session.completed",
  data: { object: { id: "cs_test_1", object: "checkout.session" } },
});

function signa(payload: string, secret = SECRET, timestamp?: number): string {
  return client.webhooks.generateTestHeaderString({ payload, secret, timestamp });
}

describe("verificaEsdeveniment", () => {
  it("accepta un avís ben signat i en retorna l'esdeveniment", () => {
    const esdeveniment = verificaEsdeveniment(client, cos, signa(cos), SECRET);
    expect(esdeveniment.id).toBe("evt_1");
    expect(esdeveniment.type).toBe("checkout.session.completed");
  });

  it("rebutja un cos alterat", () => {
    const signatura = signa(cos);
    expect(() =>
      verificaEsdeveniment(client, cos.replace("cs_test_1", "cs_test_2"), signatura, SECRET),
    ).toThrowError(ErrorSignatura);
  });

  it("rebutja una signatura feta amb un altre secret", () => {
    expect(() =>
      verificaEsdeveniment(client, cos, signa(cos, "whsec_un_altre"), SECRET),
    ).toThrowError(ErrorSignatura);
  });

  it("rebutja una signatura massa antiga (atac de repetició)", () => {
    const fa10Minuts = Math.floor(Date.now() / 1000) - 600;
    expect(() =>
      verificaEsdeveniment(client, cos, signa(cos, SECRET, fa10Minuts), SECRET),
    ).toThrowError(ErrorSignatura);
  });

  it("rebutja un avís sense capçalera de signatura", () => {
    expect(() => verificaEsdeveniment(client, cos, null, SECRET)).toThrowError(
      /Stripe-Signature/,
    );
  });
});
