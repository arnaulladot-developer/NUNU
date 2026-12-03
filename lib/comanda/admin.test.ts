import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDeDades } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { comandes } from "@/lib/db/schema";
import { executaCanviEstat, executaExhaurit } from "./accions-admin";
import { canviaEstatComanda, estableixExhaurit, llistaComandesPagades } from "./admin";
import { calculaComanda } from "./preus";
import { creaComandaPendent, llegeixExhaurits } from "./repositori";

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

describe.skipIf(!url)("panell: comandes i exhaurits (Postgres local)", () => {
  let pool: Pool;
  let db: BaseDeDades;

  const resum = calculaComanda([
    { productId: "ram-terra", midaId: "M", quantitat: 2, comentari: "per a la Marta" },
    { productId: "corona-alsacia", midaId: "S", quantitat: 1, comentari: "" },
  ]);

  /** Comanda ja pagada, com la deixa el webhook. */
  async function creaComandaPagada(pagatEl: Date): Promise<string> {
    const id = await creaComandaPendent(db, resum);
    await db
      .update(comandes)
      .set({
        estatPagament: "pagat",
        pagatEl,
        client: "Marta Puig",
        correu: "marta@example.com",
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

  describe("llistaComandesPagades", () => {
    it("només inclou comandes pagades, les més recents primer, amb les seves línies", async () => {
      const antiga = await creaComandaPagada(new Date("2026-12-01T10:00:00Z"));
      const recent = await creaComandaPagada(new Date("2026-12-03T10:00:00Z"));
      await creaComandaPendent(db, resum);
      const caducada = await creaComandaPendent(db, resum);
      await db.update(comandes).set({ estatPagament: "caducat" }).where(eq(comandes.id, caducada));

      const llista = await llistaComandesPagades(db);

      expect(llista.map((c) => c.id)).toEqual([recent, antiga]);
      expect(llista[0]).toMatchObject({
        estat: "Comprat",
        client: "Marta Puig",
        correu: "marta@example.com",
        importTotalCents: resum.importTotalCents,
        pagatEl: "2026-12-03T10:00:00.000Z",
      });
      expect(llista[0]?.linies).toHaveLength(2);
      expect(llista[0]?.linies.find((l) => l.productId === "ram-terra")).toMatchObject({
        quantitat: 2,
        comentari: "per a la Marta",
      });
    });

    it("retorna una llista buida si no hi ha cap comanda pagada", async () => {
      await creaComandaPendent(db, resum);
      expect(await llistaComandesPagades(db)).toEqual([]);
    });
  });

  describe("canviaEstatComanda", () => {
    it("canvia l'estat d'una comanda pagada", async () => {
      const id = await creaComandaPagada(new Date());
      expect(await canviaEstatComanda(db, id, "Enviat")).toBe(true);
      expect((await llistaComandesPagades(db))[0]?.estat).toBe("Enviat");
    });

    it("no toca una comanda que encara no està pagada", async () => {
      const id = await creaComandaPendent(db, resum);
      expect(await canviaEstatComanda(db, id, "Enviat")).toBe(false);
      const [fila] = await db.select().from(comandes).where(eq(comandes.id, id));
      expect(fila?.estat).toBe("Comprat");
    });

    it("diu que no si la comanda no existeix", async () => {
      expect(await canviaEstatComanda(db, "NF-ZZZZZZZZ", "Enviat")).toBe(false);
    });
  });

  describe("estableixExhaurit", () => {
    it("marca i desmarca, i repetir-ho no falla", async () => {
      await estableixExhaurit(db, "ram-terra", true);
      await estableixExhaurit(db, "ram-terra", true);
      expect([...(await llegeixExhaurits(db))]).toEqual(["ram-terra"]);

      await estableixExhaurit(db, "ram-terra", false);
      await estableixExhaurit(db, "ram-terra", false);
      expect((await llegeixExhaurits(db)).size).toBe(0);
    });
  });

  describe("accions: validació", () => {
    it("rebutja un número de comanda o un estat que no existeixen sense tocar res", async () => {
      const id = await creaComandaPagada(new Date());
      for (const entrada of [
        { comandaId: "no-es-un-numero", estat: "Enviat" },
        { comandaId: id, estat: "Hackejat" },
        { comandaId: id },
        null,
        "text",
      ]) {
        expect(await executaCanviEstat(db, entrada)).toMatchObject({ ok: false });
      }
      expect((await llistaComandesPagades(db))[0]?.estat).toBe("Comprat");
    });

    it("canvia l'estat amb una entrada vàlida i explica quan la comanda no està pagada", async () => {
      const pagada = await creaComandaPagada(new Date());
      const pendent = await creaComandaPendent(db, resum);
      expect(await executaCanviEstat(db, { comandaId: pagada, estat: "Tramitat" })).toEqual({ ok: true });
      expect(await executaCanviEstat(db, { comandaId: pendent, estat: "Tramitat" })).toMatchObject({
        ok: false,
        missatge: expect.stringContaining("pagada"),
      });
    });

    it("només accepta marcar productes del catàleg", async () => {
      expect(await executaExhaurit(db, { productId: "inventat", exhaurit: true })).toMatchObject({ ok: false });
      expect(await executaExhaurit(db, { productId: "ram-terra", exhaurit: "si" })).toMatchObject({ ok: false });
      expect((await llegeixExhaurits(db)).size).toBe(0);
      expect(await executaExhaurit(db, { productId: "ram-terra", exhaurit: true })).toEqual({ ok: true });
      expect([...(await llegeixExhaurits(db))]).toEqual(["ram-terra"]);
    });
  });
});
