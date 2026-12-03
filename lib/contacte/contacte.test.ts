import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  componMissatge,
  processaContacte,
  type DependenciesContacte,
} from "./contacte";

const entradaValida = {
  tipus: "Casament",
  data: "2027-05-14",
  lloc: "Vilafranca del Penedès",
  detalls: "80 convidats, estil boho",
  correu: " marta@example.com ",
  web: "",
};

function dependencies(canvis: Partial<DependenciesContacte> = {}) {
  return {
    permet: vi.fn(async () => ({ permesa: true })),
    envia: vi.fn(async () => {}),
    ...canvis,
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("componMissatge", () => {
  it("posa tots els camps, el correu del client i el respondre-a", () => {
    const missatge = componMissatge({ ...entradaValida, correu: "marta@example.com" } as never);
    expect(missatge.assumpte).toBe("Sol·licitud de casament des de la web");
    expect(missatge.respondreA).toBe("marta@example.com");
    expect(missatge.text).toContain("Tipus d'acte: Casament");
    expect(missatge.text).toContain("Data prevista: 2027-05-14");
    expect(missatge.text).toContain("Lloc: Vilafranca del Penedès");
    expect(missatge.text).toContain("80 convidats, estil boho");
  });

  it("diu que falta la data, el lloc o els detalls en lloc de deixar-los buits", () => {
    const missatge = componMissatge({
      tipus: "Altres",
      data: "",
      lloc: "",
      detalls: "",
      correu: "marta@example.com",
      web: "",
    });
    expect(missatge.text).toContain("Data prevista: no l'ha indicada");
    expect(missatge.text).toContain("Lloc: no l'ha indicat");
    expect(missatge.text).toContain("(no n'ha afegit cap)");
  });
});

describe("processaContacte", () => {
  it("envia el missatge quan l'entrada és vàlida, amb el correu net d'espais", async () => {
    const dep = dependencies();
    expect(await processaContacte(entradaValida, dep)).toEqual({ ok: true });
    expect(dep.envia).toHaveBeenCalledOnce();
    expect(dep.envia).toHaveBeenCalledWith(
      expect.objectContaining({ respondreA: "marta@example.com" }),
    );
  });

  it("accepta les dades opcionals buides", async () => {
    const dep = dependencies();
    const r = await processaContacte(
      { tipus: "Decoració", data: "", lloc: "", detalls: "", correu: "marta@example.com", web: "" },
      dep,
    );
    expect(r).toEqual({ ok: true });
  });

  it.each([
    ["un correu sense format", { ...entradaValida, correu: "no-es-un-correu" }, "correu vàlid"],
    ["sense correu", { ...entradaValida, correu: undefined }, "correu"],
    ["un tipus que no existeix", { ...entradaValida, tipus: "Funeral" }, "tipus d'acte"],
    ["una data impossible", { ...entradaValida, data: "2027-13-45" }, "data"],
    ["uns detalls massa llargs", { ...entradaValida, detalls: "a".repeat(2_001) }, "massa llarg"],
    ["una entrada que no és un objecte", "text", ""],
    ["una entrada nul·la", null, ""],
  ])("rebutja %s sense tocar el límit ni enviar res", async (_nom, entrada, fragment) => {
    const dep = dependencies();
    const r = await processaContacte(entrada, dep);
    expect(r).toMatchObject({ ok: false, motiu: "no-valid" });
    if (!r.ok) expect(r.missatge).toContain(fragment);
    expect(dep.permet).not.toHaveBeenCalled();
    expect(dep.envia).not.toHaveBeenCalled();
  });

  it("si un robot omple el camp amagat, diu que ha anat bé i no envia res", async () => {
    const dep = dependencies();
    expect(await processaContacte({ ...entradaValida, web: "http://spam.example" }, dep)).toEqual({ ok: true });
    expect(dep.permet).not.toHaveBeenCalled();
    expect(dep.envia).not.toHaveBeenCalled();
  });

  it("no envia res quan el visitant ha passat el límit", async () => {
    const dep = dependencies({ permet: vi.fn(async () => ({ permesa: false })) });
    expect(await processaContacte(entradaValida, dep)).toMatchObject({ ok: false, motiu: "massa-intents" });
    expect(dep.envia).not.toHaveBeenCalled();
  });

  it("si falla l'enviament, dona un missatge amb sortida alternativa i no filtra el detall", async () => {
    const dep = dependencies({
      envia: vi.fn(async () => {
        throw new Error("Resend ha respost 403 (validation_error).");
      }),
    });
    const r = await processaContacte(entradaValida, dep);
    expect(r).toMatchObject({ ok: false, motiu: "error" });
    expect(JSON.stringify(r)).not.toContain("Resend");
    expect(JSON.stringify(r)).toContain("WhatsApp");
  });

  it("si falla el límit, no envia res", async () => {
    const dep = dependencies({
      permet: vi.fn(async () => {
        throw new Error("la base de dades no respon");
      }),
    });
    expect(await processaContacte(entradaValida, dep)).toMatchObject({ ok: false, motiu: "error" });
    expect(dep.envia).not.toHaveBeenCalled();
  });
});
