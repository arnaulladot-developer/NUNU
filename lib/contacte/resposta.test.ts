import { describe, expect, it } from "vitest";
import { adrecaRespondre } from "./resposta";

describe("adrecaRespondre", () => {
  it("fa un mailto amb el correu i un assumpte en català", () => {
    const enllac = adrecaRespondre("marta@example.com", "Casament");
    const url = new URL(enllac);
    expect(url.protocol).toBe("mailto:");
    expect(decodeURIComponent(url.pathname)).toBe("marta@example.com");
    expect(url.searchParams.get("subject")).toBe("Resposta a la teva sol·licitud de casament");
  });

  it("no deixa que un correu amb «?» o «&» afegeixi destinataris", () => {
    const enllac = adrecaRespondre("a?bcc=altre@example.com&cc=un@example.com", "Altres");
    const url = new URL(enllac);
    expect(url.searchParams.has("bcc")).toBe(false);
    expect(url.searchParams.has("cc")).toBe(false);
    expect([...url.searchParams.keys()]).toEqual(["subject"]);
    expect(decodeURIComponent(url.pathname)).toBe("a?bcc=altre@example.com&cc=un@example.com");
  });
});
