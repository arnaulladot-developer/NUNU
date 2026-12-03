import { describe, expect, it } from "vitest";
import {
  COST_ENVIAMENT_CENTS,
  LLINDAR_ENVIAMENT_GRATUIT_CENTS,
  calculaEnviamentCents,
} from "./enviament";

describe("calculaEnviamentCents", () => {
  it("cobra l'enviament per sota del llindar", () => {
    expect(calculaEnviamentCents(1_500)).toBe(COST_ENVIAMENT_CENTS);
    expect(calculaEnviamentCents(LLINDAR_ENVIAMENT_GRATUIT_CENTS - 1)).toBe(490);
  });

  it("és gratuït just al llindar i per sobre", () => {
    expect(calculaEnviamentCents(LLINDAR_ENVIAMENT_GRATUIT_CENTS)).toBe(0);
    expect(calculaEnviamentCents(10_000)).toBe(0);
  });
});
