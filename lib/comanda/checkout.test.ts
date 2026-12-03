import { describe, expect, it, vi } from "vitest";
import { iniciaCheckout, type DependenciesCheckout } from "./checkout";

function dependencies(canvis: Partial<DependenciesCheckout> = {}): DependenciesCheckout {
  return {
    llegeixExhaurits: vi.fn(async () => new Set<string>()),
    creaComandaPendent: vi.fn(async () => "NF-ABCDEFGH"),
    creaSessioPagament: vi.fn(async () => ({
      id: "cs_test_1",
      url: "https://checkout.stripe.com/c/pay/cs_test_1",
    })),
    assignaSessioStripe: vi.fn(async () => undefined),
    marcaComandaCaducada: vi.fn(async () => undefined),
    ...canvis,
  };
}

const cistella = {
  articles: [{ productId: "ram-terra", midaId: "M", quantitat: 1, comentari: "" }],
};

describe("iniciaCheckout", () => {
  it("camí feliç: desa la comanda, obre la sessió i retorna l'adreça de pagament", async () => {
    const dep = dependencies();
    const r = await iniciaCheckout(cistella, dep);
    expect(r).toEqual({ ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_1" });
    expect(dep.creaComandaPendent).toHaveBeenCalledWith(
      expect.objectContaining({ importTotalCents: 2_490 }),
    );
    expect(dep.assignaSessioStripe).toHaveBeenCalledWith("NF-ABCDEFGH", "cs_test_1");
  });

  it("ignora un preu enviat pel navegador", async () => {
    const dep = dependencies();
    await iniciaCheckout(
      { articles: [{ ...cistella.articles[0], preu: 0.01, total: 1 }] },
      dep,
    );
    expect(dep.creaComandaPendent).toHaveBeenCalledWith(
      expect.objectContaining({ importProductesCents: 2_000 }),
    );
  });

  it("rebutja una cistella invàlida amb un 400 i no toca res", async () => {
    const dep = dependencies();
    for (const cos of [null, "x", {}, { articles: [] }]) {
      const r = await iniciaCheckout(cos, dep);
      expect(r).toMatchObject({ ok: false, estat: 400 });
    }
    expect(dep.creaComandaPendent).not.toHaveBeenCalled();
  });

  it("un producte exhaurit dona un 409 amb el nom i no crea cap comanda", async () => {
    const dep = dependencies({ llegeixExhaurits: async () => new Set(["ram-terra"]) });
    const r = await iniciaCheckout(cistella, dep);
    expect(r).toMatchObject({ ok: false, estat: 409 });
    expect(r.ok === false && r.missatge).toMatch(/Ram Terra/);
    expect(dep.creaComandaPendent).not.toHaveBeenCalled();
  });

  it("si Stripe falla, caduca la comanda i no filtra l'error al client", async () => {
    const dep = dependencies({
      creaSessioPagament: vi.fn(async () => {
        throw new Error("sk_test_SECRET va fallar");
      }),
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await iniciaCheckout(cistella, dep);
    expect(r).toMatchObject({ ok: false, estat: 502 });
    expect(JSON.stringify(r)).not.toContain("SECRET");
    expect(dep.marcaComandaCaducada).toHaveBeenCalledWith("NF-ABCDEFGH");
  });

  it("si la base de dades falla en desar, retorna un 500 sense obrir Stripe", async () => {
    const dep = dependencies({
      creaComandaPendent: vi.fn(async () => {
        throw new Error("connection refused postgres://u:p@host");
      }),
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await iniciaCheckout(cistella, dep);
    expect(r).toMatchObject({ ok: false, estat: 500 });
    expect(JSON.stringify(r)).not.toContain("postgres");
    expect(dep.creaSessioPagament).not.toHaveBeenCalled();
  });

  it("si no es pot lligar la sessió, el pagament continua", async () => {
    const dep = dependencies({
      assignaSessioStripe: vi.fn(async () => {
        throw new Error("timeout");
      }),
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await iniciaCheckout(cistella, dep);
    expect(r.ok).toBe(true);
  });
});
