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
    desa: vi.fn(async () => {}),
    avisa: vi.fn(async () => {}),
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
  it("desa la sol·licitud i avisa per correu quan l'entrada és vàlida, amb el correu net d'espais", async () => {
    const dep = dependencies();
    expect(await processaContacte(entradaValida, dep)).toEqual({ ok: true });
    expect(dep.desa).toHaveBeenCalledOnce();
    expect(dep.desa).toHaveBeenCalledWith(
      expect.objectContaining({ correu: "marta@example.com", tipus: "Casament" }),
    );
    expect(dep.avisa).toHaveBeenCalledOnce();
    expect(dep.avisa).toHaveBeenCalledWith(
      expect.objectContaining({ respondreA: "marta@example.com" }),
    );
  });

  it("desa abans d'avisar", async () => {
    const ordre: string[] = [];
    const dep = dependencies({
      desa: vi.fn(async () => {
        ordre.push("desa");
      }),
      avisa: vi.fn(async () => {
        ordre.push("avisa");
      }),
    });
    await processaContacte(entradaValida, dep);
    expect(ordre).toEqual(["desa", "avisa"]);
  });

  it("sense avís per correu configurat, desa i diu que ha anat bé", async () => {
    const dep = dependencies({ avisa: undefined });
    expect(await processaContacte(entradaValida, dep)).toEqual({ ok: true });
    expect(dep.desa).toHaveBeenCalledOnce();
  });

  it("si falla l'avís per correu, la sol·licitud ja és desada i el client veu que ha anat bé", async () => {
    const dep = dependencies({
      avisa: vi.fn(async () => {
        throw new Error("Resend ha respost 403 (validation_error).");
      }),
    });
    expect(await processaContacte(entradaValida, dep)).toEqual({ ok: true });
    expect(dep.desa).toHaveBeenCalledOnce();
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
  ])("rebutja %s sense tocar el límit ni desar res", async (_nom, entrada, fragment) => {
    const dep = dependencies();
    const r = await processaContacte(entrada, dep);
    expect(r).toMatchObject({ ok: false, motiu: "no-valid" });
    if (!r.ok) expect(r.missatge).toContain(fragment);
    expect(dep.permet).not.toHaveBeenCalled();
    expect(dep.desa).not.toHaveBeenCalled();
    expect(dep.avisa).not.toHaveBeenCalled();
  });

  it("si un robot omple el camp amagat, diu que ha anat bé i no desa res", async () => {
    const dep = dependencies();
    expect(await processaContacte({ ...entradaValida, web: "http://spam.example" }, dep)).toEqual({ ok: true });
    expect(dep.permet).not.toHaveBeenCalled();
    expect(dep.desa).not.toHaveBeenCalled();
    expect(dep.avisa).not.toHaveBeenCalled();
  });

  it("no desa res quan el visitant ha passat el límit", async () => {
    const dep = dependencies({ permet: vi.fn(async () => ({ permesa: false })) });
    expect(await processaContacte(entradaValida, dep)).toMatchObject({ ok: false, motiu: "massa-intents" });
    expect(dep.desa).not.toHaveBeenCalled();
    expect(dep.avisa).not.toHaveBeenCalled();
  });

  it("si no es pot desar, diu que no s'ha enviat, no avisa i no filtra el detall", async () => {
    const dep = dependencies({
      desa: vi.fn(async () => {
        throw new Error("connexió a postgres://usuari:secret@host refusada");
      }),
    });
    const r = await processaContacte(entradaValida, dep);
    expect(r).toMatchObject({ ok: false, motiu: "error" });
    expect(JSON.stringify(r)).not.toContain("secret");
    expect(JSON.stringify(r)).toContain("WhatsApp");
    expect(dep.avisa).not.toHaveBeenCalled();
  });

  it("si falla el límit, no desa res", async () => {
    const dep = dependencies({
      permet: vi.fn(async () => {
        throw new Error("la base de dades no respon");
      }),
    });
    expect(await processaContacte(entradaValida, dep)).toMatchObject({ ok: false, motiu: "error" });
    expect(dep.desa).not.toHaveBeenCalled();
  });
});
