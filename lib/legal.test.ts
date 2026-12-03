import { describe, expect, it } from "vitest";
import { PAGINES_LEGALS, TITULAR, esDniValid } from "./legal";

describe("esDniValid", () => {
  it.each([
    ["12345678Z", true],
    ["12345678A", false],
    ["1234567Z", false],
    ["12345678z", false],
    ["", false],
  ])("%s → %s", (valor, esperat) => {
    expect(esDniValid(valor)).toBe(esperat);
  });
});

describe("dades del titular", () => {
  it("el NIF publicat té la lletra de control correcta", () => {
    expect(esDniValid(TITULAR.nif)).toBe(true);
  });

  it("no queda cap dada d'identificació buida", () => {
    for (const valor of [TITULAR.nom, TITULAR.nif, TITULAR.domicili, TITULAR.correu, TITULAR.telefon]) {
      expect(valor.trim()).not.toBe("");
    }
  });

  it("les rutes legals són úniques i comencen per /", () => {
    const rutes = PAGINES_LEGALS.map((pagina) => pagina.ruta);
    expect(new Set(rutes).size).toBe(rutes.length);
    for (const ruta of rutes) expect(ruta.startsWith("/")).toBe(true);
  });
});
