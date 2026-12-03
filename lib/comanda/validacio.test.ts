import { describe, expect, it } from "vitest";
import { esquemaCistella } from "./validacio";

const linia = { productId: "ram-terra", midaId: "M", quantitat: 1, comentari: "" };

describe("esquemaCistella", () => {
  it("accepta una cistella vàlida i omple el comentari buit", () => {
    const r = esquemaCistella.safeParse({
      articles: [{ productId: "ram-terra", midaId: "M", quantitat: 2 }],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.articles[0]?.comentari).toBe("");
  });

  it("descarta camps desconeguts, com un preu enviat pel navegador", () => {
    const r = esquemaCistella.safeParse({ articles: [{ ...linia, preu: 0.01 }] });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.articles[0]).not.toHaveProperty("preu");
  });

  it("rebutja la cistella buida", () => {
    expect(esquemaCistella.safeParse({ articles: [] }).success).toBe(false);
  });

  it.each([0, -1, 21, 1.5, "2"])("rebutja la quantitat %j", (quantitat) => {
    expect(
      esquemaCistella.safeParse({ articles: [{ ...linia, quantitat }] }).success,
    ).toBe(false);
  });

  it("rebutja la mateixa línia repetida", () => {
    expect(
      esquemaCistella.safeParse({ articles: [linia, { ...linia }] }).success,
    ).toBe(false);
  });

  it("accepta el mateix producte en dues mides", () => {
    expect(
      esquemaCistella.safeParse({ articles: [linia, { ...linia, midaId: "L" }] })
        .success,
    ).toBe(true);
  });

  it("rebutja comentaris massa llargs i retalla espais", () => {
    expect(
      esquemaCistella.safeParse({
        articles: [{ ...linia, comentari: "a".repeat(501) }],
      }).success,
    ).toBe(false);
    const r = esquemaCistella.safeParse({
      articles: [{ ...linia, comentari: "  per a la Marta  " }],
    });
    if (r.success) expect(r.data.articles[0]?.comentari).toBe("per a la Marta");
  });

  it("rebutja més de 30 línies", () => {
    const articles = Array.from({ length: 31 }, (_, i) => ({
      ...linia,
      midaId: `X${i}`,
    }));
    expect(esquemaCistella.safeParse({ articles }).success).toBe(false);
  });
});
