import { describe, expect, it, vi } from "vitest";
import {
  MISSATGE_ERROR_PAGAMENT,
  esAdrecaDePagament,
  iniciaPagament,
  type ArticleCistellaEnviat,
} from "./pagament-client";

const cistella: ArticleCistellaEnviat[] = [
  { productId: "ram-terra", midaId: "M", quantitat: 2, comentari: "per a la Marta" },
];

function resposta(cos: unknown, estat = 200): Response {
  return new Response(typeof cos === "string" ? cos : JSON.stringify(cos), { status: estat });
}

describe("esAdrecaDePagament", () => {
  it.each([
    ["https://checkout.stripe.com/c/pay/cs_test_abc#frag", true],
    ["http://checkout.stripe.com/c/pay/cs_test_abc", false],
    ["https://checkout.stripe.com.evil.example/c/pay", false],
    ["https://evil.example/checkout.stripe.com", false],
    ["javascript:alert(1)", false],
    ["no és una adreça", false],
    [null, false],
    [42, false],
  ])("%s → %s", (valor, esperat) => {
    expect(esAdrecaDePagament(valor)).toBe(esperat);
  });
});

describe("iniciaPagament", () => {
  it("envia només producte, mida, quantitat i comentari, i retorna l'adreça de Stripe", async () => {
    const peticio = vi.fn(async () => resposta({ url: "https://checkout.stripe.com/c/pay/cs_test_1" }));
    const conPreu = [{ ...cistella[0]!, preu: 1 }] as unknown as ArticleCistellaEnviat[];

    const resultat = await iniciaPagament(conPreu, peticio as unknown as typeof fetch);

    expect(resultat).toEqual({ ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_1" });
    const [adreca, opcions] = peticio.mock.calls[0] as unknown as [string, RequestInit];
    expect(adreca).toBe("/api/checkout");
    expect(opcions.method).toBe("POST");
    expect(JSON.parse(opcions.body as string)).toEqual({ articles: cistella });
  });

  it("mostra el missatge que explica el servidor (p. ex. un ram exhaurit)", async () => {
    const peticio = vi.fn(async () => resposta({ error: "Ram Terra s'ha exhaurit." }, 409));
    expect(await iniciaPagament(cistella, peticio as unknown as typeof fetch)).toEqual({
      ok: false,
      missatge: "Ram Terra s'ha exhaurit.",
    });
  });

  it("mostra el missatge del límit de peticions", async () => {
    const peticio = vi.fn(async () =>
      resposta({ error: "Has fet massa intents. Espera uns minuts i torna-ho a provar." }, 429),
    );
    const resultat = await iniciaPagament(cistella, peticio as unknown as typeof fetch);
    expect(resultat).toMatchObject({ ok: false, missatge: expect.stringContaining("massa intents") });
  });

  it("amb un error sense cos JSON, dona el missatge genèric", async () => {
    const peticio = vi.fn(async () => resposta("<html>Bad gateway</html>", 502));
    expect(await iniciaPagament(cistella, peticio as unknown as typeof fetch)).toEqual({
      ok: false,
      missatge: MISSATGE_ERROR_PAGAMENT,
    });
  });

  it("si no hi ha xarxa, ho diu i assegura que no s'ha cobrat res", async () => {
    const peticio = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const resultat = await iniciaPagament(cistella, peticio as unknown as typeof fetch);
    expect(resultat).toMatchObject({ ok: false, missatge: expect.stringContaining("No s'ha fet cap càrrec") });
  });

  it.each([
    ["una adreça d'un altre domini", { url: "https://evil.example/pay" }],
    ["una resposta sense adreça", {}],
    ["una adreça que no és text", { url: 7 }],
  ])("no hi envia el client si el servidor retorna %s", async (_nom, cos) => {
    const peticio = vi.fn(async () => resposta(cos));
    expect(await iniciaPagament(cistella, peticio as unknown as typeof fetch)).toEqual({
      ok: false,
      missatge: MISSATGE_ERROR_PAGAMENT,
    });
  });
});
