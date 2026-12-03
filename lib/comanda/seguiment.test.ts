import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BaseDeDades } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { comandes } from "@/lib/db/schema";
import { calculaComanda } from "./preus";
import { creaComandaPendent } from "./repositori";
import {
  cercaComandaSeguiment,
  consultaSeguiment,
  type ComandaSeguiment,
  type DependenciesSeguiment,
} from "./seguiment";

describe("consultaSeguiment", () => {
  const comanda: ComandaSeguiment = {
    id: "NF-7QXT2M9K",
    estat: "Enviat",
    pagatEl: "2026-12-03T10:00:00.000Z",
    importEnviamentCents: 0,
    importTotalCents: 5_500,
    linies: [{ nomProducte: "Ram Terra", etiquetaMida: "M", quantitat: 2 }],
  };

  function dependencies(sobreescriu: Partial<DependenciesSeguiment> = {}) {
    return {
      permet: vi.fn(async () => ({ permesa: true })),
      cerca: vi.fn(async () => comanda as ComandaSeguiment | null),
      ...sobreescriu,
    };
  }

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("retorna la comanda quan el número i el correu coincideixen", async () => {
    const dep = dependencies();
    expect(await consultaSeguiment({ numero: "NF-7QXT2M9K", correu: "marta@example.com" }, dep)).toEqual({
      ok: true,
      comanda,
    });
  });

  it("normalitza el número (majúscules, espais) i el correu abans de cercar", async () => {
    const dep = dependencies();
    await consultaSeguiment({ numero: "  nf-7qxt2m9k ", correu: " marta@example.com " }, dep);
    expect(dep.cerca).toHaveBeenCalledWith("NF-7QXT2M9K", "marta@example.com");
  });

  it.each([
    [{ numero: "NF-123", correu: "marta@example.com" }],
    [{ numero: "NF-7QXT2M9K", correu: "no-es-un-correu" }],
    [{ numero: "NF-7QXT2M9K" }],
    [{ numero: "NF-0000000O", correu: "marta@example.com" }],
    [null],
    ["text"],
  ])("rebutja una entrada no vàlida sense tocar el límit ni la base de dades (%j)", async (entrada) => {
    const dep = dependencies();
    expect(await consultaSeguiment(entrada, dep)).toMatchObject({ ok: false, motiu: "no-valid" });
    expect(dep.permet).not.toHaveBeenCalled();
    expect(dep.cerca).not.toHaveBeenCalled();
  });

  it("no cerca res quan el visitant ha passat el límit", async () => {
    const dep = dependencies({ permet: vi.fn(async () => ({ permesa: false })) });
    expect(await consultaSeguiment({ numero: "NF-7QXT2M9K", correu: "marta@example.com" }, dep)).toMatchObject({
      ok: false,
      motiu: "massa-intents",
    });
    expect(dep.cerca).not.toHaveBeenCalled();
  });

  it("diu «no trobada» sense distingir número desconegut de correu equivocat", async () => {
    const dep = dependencies({ cerca: vi.fn(async () => null) });
    const resultat = await consultaSeguiment({ numero: "NF-7QXT2M9K", correu: "altre@example.com" }, dep);
    expect(resultat).toMatchObject({ ok: false, motiu: "no-trobada" });
    expect(JSON.stringify(resultat)).not.toMatch(/correu (és|equivocat)|no existeix/i);
  });

  it("no filtra el detall d'un error intern", async () => {
    const dep = dependencies({
      cerca: vi.fn(async () => {
        throw new Error("connexió a postgres://usuari:secret@host refusada");
      }),
    });
    const resultat = await consultaSeguiment({ numero: "NF-7QXT2M9K", correu: "marta@example.com" }, dep);
    expect(resultat).toMatchObject({ ok: false, motiu: "error" });
    expect(JSON.stringify(resultat)).not.toContain("secret");
  });

  it("si falla el límit, no deixa passar la consulta", async () => {
    const dep = dependencies({
      permet: vi.fn(async () => {
        throw new Error("la base de dades no respon");
      }),
    });
    expect(await consultaSeguiment({ numero: "NF-7QXT2M9K", correu: "marta@example.com" }, dep)).toMatchObject({
      ok: false,
      motiu: "error",
    });
    expect(dep.cerca).not.toHaveBeenCalled();
  });
});

/**
 * Prova d'integració contra un Postgres local (vegeu `repositori.test.ts`):
 * només s'executa amb `TEST_DATABASE_URL` a localhost, i buida les taules.
 */
const url = process.env.TEST_DATABASE_URL;
const esLocal = (() => {
  if (!url || !URL.canParse(url)) return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
})();
if (url && !esLocal) {
  throw new Error("TEST_DATABASE_URL ha d'apuntar a localhost: les proves buiden les taules.");
}

describe.skipIf(!url)("cercaComandaSeguiment (Postgres local)", () => {
  let pool: Pool;
  let db: BaseDeDades;

  const resum = calculaComanda([
    { productId: "ram-terra", midaId: "M", quantitat: 2, comentari: "per a la Marta" },
    { productId: "corona-alsacia", midaId: "S", quantitat: 1, comentari: "" },
  ]);

  async function creaComandaPagada(): Promise<string> {
    const id = await creaComandaPendent(db, resum);
    await db
      .update(comandes)
      .set({
        estatPagament: "pagat",
        pagatEl: new Date("2026-12-03T10:00:00Z"),
        estat: "Tramitat",
        client: "Marta Puig",
        correu: "Marta@Example.com",
        telefon: "+34600111222",
        adreca: "Carrer Major, 12, 08720 Vilafranca del Penedès, ES",
      })
      .where(eq(comandes.id, id));
    return id;
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 2 });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await db.execute(sql`truncate comandes, rams_exhaurits, stripe_esdeveniments cascade`);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("troba la comanda pagada amb el número i el correu, sense distingir majúscules", async () => {
    const id = await creaComandaPagada();
    const trobada = await cercaComandaSeguiment(db, id, "marta@example.COM");
    expect(trobada).toMatchObject({
      id,
      estat: "Tramitat",
      pagatEl: "2026-12-03T10:00:00.000Z",
      importTotalCents: resum.importTotalCents,
    });
    expect(trobada?.linies).toHaveLength(2);
  });

  it("no retorna ni adreça ni telèfon ni nom del client", async () => {
    const id = await creaComandaPagada();
    const text = JSON.stringify(await cercaComandaSeguiment(db, id, "marta@example.com"));
    expect(text).not.toMatch(/Carrer Major|600111222|Marta Puig|per a la Marta/);
  });

  it("no la troba amb un altre correu ni amb un número desconegut", async () => {
    const id = await creaComandaPagada();
    expect(await cercaComandaSeguiment(db, id, "altre@example.com")).toBeNull();
    expect(await cercaComandaSeguiment(db, "NF-ZZZZZZZZ", "marta@example.com")).toBeNull();
  });

  it("no troba una comanda que encara no s'ha pagat", async () => {
    const id = await creaComandaPendent(db, resum);
    expect(await cercaComandaSeguiment(db, id, "marta@example.com")).toBeNull();
  });

  it("un correu amb comodins no coincideix amb tot", async () => {
    const id = await creaComandaPagada();
    expect(await cercaComandaSeguiment(db, id, "%@example.com")).toBeNull();
    expect(await cercaComandaSeguiment(db, id, "_arta@example.com")).toBeNull();
  });
});
