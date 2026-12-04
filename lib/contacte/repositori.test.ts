import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDeDades } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { executaEsborraSollicitud, executaEstatSollicitud } from "./accions-admin";
import type { DadesContacte } from "./contacte";
import {
  canviaEstatSollicitud,
  desaSollicitud,
  esborraSollicitud,
  llistaSollicituds,
  netejaSollicitudsAntigues,
} from "./repositori";

/**
 * Prova d'integració contra un Postgres local (vegeu
 * `lib/comanda/repositori.test.ts`): només s'executa amb `TEST_DATABASE_URL` a
 * localhost, i buida les taules.
 */
const url = process.env.TEST_DATABASE_URL;
const esLocal = (() => {
  if (!url || !URL.canParse(url)) return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
})();
if (url && !esLocal) {
  throw new Error("TEST_DATABASE_URL ha d'apuntar a localhost: les proves buiden les taules.");
}

const dades: DadesContacte = {
  tipus: "Casament",
  data: "2027-05-14",
  lloc: "Vilafranca del Penedès",
  detalls: "80 convidats, estil boho.\nCentres de taula i arc d'entrada.",
  correu: "marta@example.com",
  web: "",
};

describe.skipIf(!url)("sol·licituds de contacte (Postgres local)", () => {
  let pool: Pool;
  let db: BaseDeDades;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 2 });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await db.execute(sql`truncate sollicituds_contacte restart identity`);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("desa totes les dades i la sol·licitud comença com a nova", async () => {
    await desaSollicitud(db, dades);
    const [fila] = await llistaSollicituds(db);
    expect(fila).toMatchObject({
      estat: "nova",
      tipus: "Casament",
      dataActe: "2027-05-14",
      lloc: "Vilafranca del Penedès",
      detalls: dades.detalls,
      correu: "marta@example.com",
    });
    expect(new Date(fila!.creadaEl).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("desa la data buida com a NULL i els textos buits com a cadena buida", async () => {
    await desaSollicitud(db, { ...dades, data: "", lloc: "", detalls: "" });
    const [fila] = await llistaSollicituds(db);
    expect(fila).toMatchObject({ dataActe: null, lloc: "", detalls: "" });
  });

  it("desa el text tal com ve, sense interpretar-lo (SQL, HTML, cometes)", async () => {
    const dolent = "'); drop table sollicituds_contacte; -- <script>alert(1)</script> %_";
    await desaSollicitud(db, { ...dades, detalls: dolent });
    const [fila] = await llistaSollicituds(db);
    expect(fila!.detalls).toBe(dolent);
  });

  it("llista les noves primer i, dins de cada grup, les més recents", async () => {
    await desaSollicitud(db, { ...dades, correu: "a@example.com" });
    await desaSollicitud(db, { ...dades, correu: "b@example.com" });
    await desaSollicitud(db, { ...dades, correu: "c@example.com" });
    const abans = await llistaSollicituds(db);
    const idB = abans.find((s) => s.correu === "b@example.com")!.id;
    await canviaEstatSollicitud(db, idB, "gestionada");

    const despres = await llistaSollicituds(db);
    expect(despres.map((s) => s.correu)).toEqual([
      "c@example.com",
      "a@example.com",
      "b@example.com",
    ]);
    expect(despres.map((s) => s.estat)).toEqual(["nova", "nova", "gestionada"]);
  });

  it("canvia l'estat en tots dos sentits i diu false si no existeix", async () => {
    await desaSollicitud(db, dades);
    const [fila] = await llistaSollicituds(db);
    expect(await canviaEstatSollicitud(db, fila!.id, "gestionada")).toBe(true);
    expect((await llistaSollicituds(db))[0]!.estat).toBe("gestionada");
    expect(await canviaEstatSollicitud(db, fila!.id, "nova")).toBe(true);
    expect((await llistaSollicituds(db))[0]!.estat).toBe("nova");
    expect(await canviaEstatSollicitud(db, 99_999, "gestionada")).toBe(false);
  });

  it("només esborra les gestionades: una de nova es manté", async () => {
    await desaSollicitud(db, dades);
    const [fila] = await llistaSollicituds(db);
    expect(await esborraSollicitud(db, fila!.id)).toBe(false);
    expect(await llistaSollicituds(db)).toHaveLength(1);

    await canviaEstatSollicitud(db, fila!.id, "gestionada");
    expect(await esborraSollicitud(db, fila!.id)).toBe(true);
    expect(await llistaSollicituds(db)).toHaveLength(0);
    expect(await esborraSollicitud(db, fila!.id)).toBe(false);
  });

  it("neteja les sol·licituds de més de 12 mesos, també les noves, i deixa les recents", async () => {
    await desaSollicitud(db, { ...dades, correu: "vella@example.com" });
    await desaSollicitud(db, { ...dades, correu: "gairebe@example.com" });
    await desaSollicitud(db, { ...dades, correu: "recent@example.com" });
    await db.execute(
      sql`update sollicituds_contacte set creada_el = now() - interval '13 months' where correu = 'vella@example.com'`,
    );
    await db.execute(
      sql`update sollicituds_contacte set creada_el = now() - interval '11 months' where correu = 'gairebe@example.com'`,
    );

    expect(await netejaSollicitudsAntigues(db)).toBe(1);
    const correus = (await llistaSollicituds(db)).map((s) => s.correu).sort();
    expect(correus).toEqual(["gairebe@example.com", "recent@example.com"]);
    expect(await netejaSollicitudsAntigues(db)).toBe(0);
  });

  describe("accions: validació de l'entrada", () => {
    it.each([
      ["un id que no és un número", { id: "1; drop table x", estat: "gestionada" }],
      ["un id negatiu", { id: -1, estat: "gestionada" }],
      ["un id decimal", { id: 1.5, estat: "gestionada" }],
      ["un estat que no existeix", { id: 1, estat: "esborrada" }],
      ["una entrada buida", null],
    ])("l'estat rebutja %s sense tocar la base de dades", async (_nom, entrada) => {
      await desaSollicitud(db, dades);
      const r = await executaEstatSollicitud(db, entrada);
      expect(r).toMatchObject({ ok: false });
      expect((await llistaSollicituds(db))[0]!.estat).toBe("nova");
    });

    it("esborrar rebutja un id invàlid", async () => {
      expect(await executaEsborraSollicitud(db, { id: "abc" })).toMatchObject({ ok: false });
      expect(await executaEsborraSollicitud(db, undefined)).toMatchObject({ ok: false });
    });

    it("esborrar una sol·licitud nova explica què cal fer", async () => {
      await desaSollicitud(db, dades);
      const [fila] = await llistaSollicituds(db);
      const r = await executaEsborraSollicitud(db, { id: fila!.id });
      expect(r).toMatchObject({ ok: false, missatge: expect.stringContaining("gestionada") });
    });

    it("l'estat i l'esborrat vàlids funcionen", async () => {
      await desaSollicitud(db, dades);
      const [fila] = await llistaSollicituds(db);
      expect(await executaEstatSollicitud(db, { id: fila!.id, estat: "gestionada" })).toEqual({ ok: true });
      expect(await executaEsborraSollicitud(db, { id: fila!.id })).toEqual({ ok: true });
      expect(await executaEstatSollicitud(db, { id: 99_999, estat: "nova" })).toMatchObject({ ok: false });
    });
  });
});
