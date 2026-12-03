import { describe, expect, it } from "vitest";
import { PRODUCTES, type Producte } from "../data";
import { ErrorCistella, IMPORT_TOTAL_MAXIM_CENTS, calculaComanda } from "./preus";

const article = (productId: string, midaId: string, quantitat = 1) => ({
  productId,
  midaId,
  quantitat,
  comentari: "",
});

describe("calculaComanda", () => {
  it("calcula en cèntims amb els preus del catàleg i afegeix l'enviament", () => {
    // Ram Terra M = 20 €: per sota de 45 €, 4,90 € d'enviament.
    const r = calculaComanda([article("ram-terra", "M")]);
    expect(r.importProductesCents).toBe(2_000);
    expect(r.importEnviamentCents).toBe(490);
    expect(r.importTotalCents).toBe(2_490);
    expect(r.linies[0]).toMatchObject({
      nomProducte: "Ram Terra",
      etiquetaMida: "M",
      preuUnitatCents: 2_000,
    });
  });

  it("multiplica per la quantitat i suma les línies", () => {
    const r = calculaComanda([article("ram-terra", "S", 2), article("corona-alsacia", "L")]);
    expect(r.importProductesCents).toBe(2 * 1_500 + 3_500);
  });

  it("no cobra enviament a partir de 45 €", () => {
    const r = calculaComanda([article("corona-alsacia", "L"), article("ram-terra", "L")]);
    expect(r.importProductesCents).toBe(6_000);
    expect(r.importEnviamentCents).toBe(0);
    expect(r.importTotalCents).toBe(6_000);
  });

  it("el total és sempre productes + enviament", () => {
    for (const producte of PRODUCTES) {
      for (const mida of producte.mides) {
        const r = calculaComanda([article(producte.id, mida.id)]);
        expect(r.importTotalCents).toBe(r.importProductesCents + r.importEnviamentCents);
      }
    }
  });

  it("evita errors de coma flotant amb preus amb decimals", () => {
    const catalog: Producte[] = [
      { ...PRODUCTES[0]!, id: "prova", mides: [{ id: "U", etiqueta: "Única", detall: "", preu: 19.99 }] },
    ];
    const r = calculaComanda([article("prova", "U", 3)], { catalog });
    expect(r.importProductesCents).toBe(5_997);
  });

  it("rebutja un producte que no existeix", () => {
    expect(() => calculaComanda([article("no-existeix", "M")])).toThrowError(
      expect.objectContaining({ motiu: "producte-desconegut" }),
    );
  });

  it("rebutja una mida que el producte no té", () => {
    expect(() => calculaComanda([article("centre-alsacia", "XL")])).toThrowError(
      expect.objectContaining({ motiu: "mida-desconeguda" }),
    );
  });

  it("rebutja un producte exhaurit i diu quin és", () => {
    const f = () =>
      calculaComanda([article("ram-terra", "M")], { exhaurits: new Set(["ram-terra"]) });
    expect(f).toThrowError(ErrorCistella);
    expect(f).toThrowError(/Ram Terra/);
  });

  it("rebutja una comanda per sobre del màxim de Bizum", () => {
    // 10 rams L × 20 unitats = 5.000 € exactes: encara es pot pagar.
    const alLimit = Array.from({ length: 10 }, (_, i) =>
      article(PRODUCTES[i]!.id, "L", 20),
    );
    expect(calculaComanda(alLimit).importTotalCents).toBe(IMPORT_TOTAL_MAXIM_CENTS);
    // Qualsevol línia més el fa passar dels 5.000 €.
    const perSobre = [...alLimit, article("corona-alsacia", "S")];
    expect(() => calculaComanda(perSobre)).toThrowError(
      expect.objectContaining({ motiu: "import-massa-alt" }),
    );
  });
});
