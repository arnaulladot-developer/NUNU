import { describe, expect, it } from "vitest";
import {
  ErrorEntorn,
  llegeixEntorn,
  llegeixEntornAutenticacio,
  llegeixEntornCorreu,
  llegeixEntornPagaments,
} from "./env";

const AGRUPADA =
  "postgresql://usuari:secret-de-prova@ep-cool-rain-123456-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require";
const DIRECTA =
  "postgresql://usuari:secret-de-prova@ep-cool-rain-123456.eu-central-1.aws.neon.tech/neondb?sslmode=require";

function missatgeDeError(font: Record<string, string | undefined>): string {
  try {
    llegeixEntorn(font);
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorEntorn);
    return (error as Error).message;
  }
  throw new Error("S'esperava un error d'entorn i no n'hi ha hagut cap.");
}

describe("llegeixEntorn", () => {
  it("accepta l'adreça agrupada de Neon", () => {
    expect(llegeixEntorn({ DATABASE_URL: AGRUPADA }).DATABASE_URL).toBe(AGRUPADA);
  });

  it("accepta un Postgres local sense «-pooler»", () => {
    const local = "postgres://nunu:nunu@localhost:5432/nunu";
    expect(llegeixEntorn({ DATABASE_URL: local }).DATABASE_URL).toBe(local);
  });

  it("rebutja l'adreça directa de Neon i explica per què", () => {
    expect(missatgeDeError({ DATABASE_URL: DIRECTA })).toContain("agrupada");
  });

  it("diu que falta la variable", () => {
    const missatge = missatgeDeError({});
    expect(missatge).toContain("DATABASE_URL");
    expect(missatge).toContain("Falta");
  });

  it("rebutja un protocol que no és Postgres", () => {
    expect(missatgeDeError({ DATABASE_URL: "https://exemple.cat/db" })).toContain(
      "postgres",
    );
  });

  it("no repeteix mai la contrasenya als missatges", () => {
    expect(missatgeDeError({ DATABASE_URL: DIRECTA })).not.toContain("secret-de-prova");
    expect(missatgeDeError({ DATABASE_URL: "no-es-una-url-secret-de-prova" })).not.toContain(
      "secret-de-prova",
    );
  });
});

describe("llegeixEntornPagaments", () => {
  const valides = {
    STRIPE_SECRET_KEY: "sk_test_abc123",
    STRIPE_WEBHOOK_SECRET: "whsec_abc123",
    SITE_URL: "https://nunu.example/",
  };

  it("accepta una configuració vàlida i treu la barra final de SITE_URL", () => {
    expect(llegeixEntornPagaments(valides).SITE_URL).toBe("https://nunu.example");
  });

  it("diu quines variables falten", () => {
    expect(() => llegeixEntornPagaments({})).toThrowError(/STRIPE_SECRET_KEY[\s\S]*STRIPE_WEBHOOK_SECRET[\s\S]*SITE_URL/);
  });

  it("rebutja claus amb un format que no és de Stripe sense repetir-ne el valor", () => {
    const secret = "contrasenya-secreta-que-no-ha-de-sortir";
    try {
      llegeixEntornPagaments({ ...valides, STRIPE_SECRET_KEY: secret });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ErrorEntorn);
      expect(String(error)).toMatch(/sk_test_/);
      expect(String(error)).not.toContain(secret);
    }
  });

  it("rebutja un secret de webhook que no és un whsec_", () => {
    expect(() =>
      llegeixEntornPagaments({ ...valides, STRIPE_WEBHOOK_SECRET: "sk_test_x" }),
    ).toThrowError(/whsec_/);
  });
});

describe("llegeixEntornAutenticacio", () => {
  const valides = {
    BETTER_AUTH_SECRET: "a".repeat(32),
    SITE_URL: "https://nunu.example/",
  };

  it("accepta una configuració vàlida i treu la barra final de SITE_URL", () => {
    expect(llegeixEntornAutenticacio(valides).SITE_URL).toBe("https://nunu.example");
  });

  it("diu quines variables falten", () => {
    expect(() => llegeixEntornAutenticacio({})).toThrowError(
      /BETTER_AUTH_SECRET[\s\S]*SITE_URL/,
    );
  });

  it("rebutja un secret curt sense repetir-ne el valor", () => {
    const curt = "massa-curt-i-secret";
    try {
      llegeixEntornAutenticacio({ ...valides, BETTER_AUTH_SECRET: curt });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ErrorEntorn);
      expect(String(error)).toMatch(/32 caràcters/);
      expect(String(error)).not.toContain(curt);
    }
  });
});

describe("llegeixEntornCorreu", () => {
  it("només cal la clau: remitent i destinatari tenen valor per defecte", () => {
    const entorn = llegeixEntornCorreu({ RESEND_API_KEY: "re_clau_de_prova" });
    expect(entorn.CORREU_REMITENT).toBe("Nunu Flowers <onboarding@resend.dev>");
    expect(entorn.CORREU_DESTINATARI).toBe("nunuflowersboutique@gmail.com");
  });

  it("deixa canviar el remitent i el destinatari", () => {
    const entorn = llegeixEntornCorreu({
      RESEND_API_KEY: "re_clau_de_prova",
      CORREU_REMITENT: "Nunu Flowers <hola@exemple.com>",
      CORREU_DESTINATARI: "altra@exemple.com",
    });
    expect(entorn.CORREU_REMITENT).toBe("Nunu Flowers <hola@exemple.com>");
    expect(entorn.CORREU_DESTINATARI).toBe("altra@exemple.com");
  });

  it("falla sense clau, i el missatge no repeteix cap valor", () => {
    expect(() => llegeixEntornCorreu({})).toThrow(/RESEND_API_KEY/);
  });

  it("falla amb una clau que no és de Resend, sense repetir-la", () => {
    try {
      llegeixEntornCorreu({ RESEND_API_KEY: "sk_test_secret-que-no-ha-de-sortir" });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).toContain("re_");
      expect((error as Error).message).not.toContain("secret-que-no-ha-de-sortir");
    }
  });

  it("falla amb un destinatari que no és un correu", () => {
    expect(() =>
      llegeixEntornCorreu({ RESEND_API_KEY: "re_clau_de_prova", CORREU_DESTINATARI: "no-correu" }),
    ).toThrow(/CORREU_DESTINATARI/);
  });
});
