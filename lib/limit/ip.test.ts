import { describe, expect, it } from "vitest";
import { empremtaIp, ipDelVisitant } from "./ip";

describe("ipDelVisitant", () => {
  it("prefereix la capçalera que posa el host a la que pot enviar el visitant", () => {
    const capcaleres = new Headers({
      "x-forwarded-for": "6.6.6.6",
      "x-nf-client-connection-ip": "198.51.100.4",
    });
    expect(ipDelVisitant(capcaleres)).toBe("198.51.100.4");
  });

  it("agafa la primera IP d'una llista separada per comes", () => {
    expect(ipDelVisitant(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe(
      "203.0.113.9",
    );
  });

  it("fa servir una clau compartida quan no hi ha cap capçalera", () => {
    expect(ipDelVisitant(new Headers())).toBe("desconeguda");
  });

  it("ignora capçaleres buides", () => {
    const capcaleres = new Headers({ "x-real-ip": " ", "x-forwarded-for": "203.0.113.9" });
    expect(ipDelVisitant(capcaleres)).toBe("203.0.113.9");
  });
});

describe("empremtaIp", () => {
  const secret = "a".repeat(32);

  it("és estable per a la mateixa IP i el mateix secret", () => {
    expect(empremtaIp("203.0.113.9", secret)).toBe(empremtaIp("203.0.113.9", secret));
  });

  it("canvia amb la IP i amb el secret", () => {
    expect(empremtaIp("203.0.113.9", secret)).not.toBe(empremtaIp("203.0.113.10", secret));
    expect(empremtaIp("203.0.113.9", secret)).not.toBe(empremtaIp("203.0.113.9", "b".repeat(32)));
  });

  it("no deixa la IP llegible", () => {
    const empremta = empremtaIp("203.0.113.9", secret);
    expect(empremta).toMatch(/^[0-9a-f]{32}$/);
    expect(empremta).not.toContain("203");
  });
});
