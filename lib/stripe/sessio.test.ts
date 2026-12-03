import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { calculaComanda } from "@/lib/comanda/preus";
import { construeixParametresSessio, creaSessioPagament } from "./sessio";

const resum = calculaComanda([
  { productId: "ram-terra", midaId: "M", quantitat: 2, comentari: "" },
]);
const opcions = {
  comandaId: "NF-ABCDEFGH",
  resum,
  urlBase: "https://nunu.example",
  araSegons: 1_800_000_000,
};

describe("construeixParametresSessio", () => {
  const params = construeixParametresSessio(opcions);

  it("cobra els imports del servidor en cèntims i en euros", () => {
    expect(params.mode).toBe("payment");
    expect(params.line_items).toEqual([
      {
        quantity: 2,
        price_data: {
          currency: "eur",
          unit_amount: 2_000,
          product_data: { name: "Ram Terra (mida M)" },
        },
      },
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: 490,
          product_data: { name: "Enviament" },
        },
      },
    ]);
  });

  it("la suma de les línies coincideix amb el total de la comanda", () => {
    const suma = (params.line_items ?? []).reduce(
      (total, l) => total + (l.price_data?.unit_amount ?? 0) * (l.quantity ?? 0),
      0,
    );
    expect(suma).toBe(resum.importTotalCents);
  });

  it("no afegeix la línia d'enviament quan és gratuït", () => {
    const gran = calculaComanda([
      { productId: "corona-alsacia", midaId: "L", quantitat: 2, comentari: "" },
    ]);
    const p = construeixParametresSessio({ ...opcions, resum: gran });
    expect(p.line_items).toHaveLength(1);
  });

  it("lliga la sessió a la comanda de dues maneres", () => {
    expect(params.client_reference_id).toBe("NF-ABCDEFGH");
    expect(params.metadata).toEqual({ comanda_id: "NF-ABCDEFGH" });
    expect(params.payment_intent_data?.metadata).toEqual({ comanda_id: "NF-ABCDEFGH" });
  });

  it("recull dades d'enviament només d'Espanya i el telèfon", () => {
    expect(params.shipping_address_collection).toEqual({ allowed_countries: ["ES"] });
    expect(params.phone_number_collection).toEqual({ enabled: true });
  });

  it("caduca d'aquí a una hora, dins del marge que accepta Stripe (30 min - 24 h)", () => {
    expect(params.expires_at).toBe(1_800_000_000 + 3_600);
  });

  it("les adreces de retorn apunten a la web configurada", () => {
    expect(params.success_url).toBe("https://nunu.example/comanda/confirmada?comanda=NF-ABCDEFGH");
    expect(params.cancel_url).toBe("https://nunu.example/");
  });
});

describe("creaSessioPagament", () => {
  function clientFals(sessio: Partial<Stripe.Checkout.Session>) {
    const create = vi.fn(async () => sessio as Stripe.Checkout.Session);
    return { create, client: { checkout: { sessions: { create } } } as unknown as Stripe };
  }

  it("envia la clau d'idempotència basada en la comanda i retorna id i adreça", async () => {
    const { create, client } = clientFals({ id: "cs_test_1", url: "https://checkout.stripe.com/x" });
    const r = await creaSessioPagament(client, opcions);
    expect(r).toEqual({ id: "cs_test_1", url: "https://checkout.stripe.com/x" });
    expect(create).toHaveBeenCalledWith(expect.any(Object), {
      idempotencyKey: "checkout-NF-ABCDEFGH",
    });
  });

  it("falla si Stripe no retorna l'adreça", async () => {
    const { client } = clientFals({ id: "cs_test_1", url: null });
    await expect(creaSessioPagament(client, opcions)).rejects.toThrow(/adreça/);
  });
});
