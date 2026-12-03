import { describe, expect, it } from "vitest";
import { FORMAT_ID_COMANDA, generaIdComanda } from "./id";

describe("generaIdComanda", () => {
  it("té el format NF- seguit de 8 símbols sense caràcters ambigus", () => {
    for (let i = 0; i < 200; i++) {
      expect(generaIdComanda()).toMatch(FORMAT_ID_COMANDA);
    }
  });

  it("no repeteix números en mil intents", () => {
    const ids = new Set(Array.from({ length: 1_000 }, generaIdComanda));
    expect(ids.size).toBe(1_000);
  });

  it("el número d'exemple del prototip té el mateix format", () => {
    expect("NF-7QXT2M9K").toMatch(FORMAT_ID_COMANDA);
  });
});
