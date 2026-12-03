import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BaseDeDades } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { comandaArticles, comandes, ramsExhaurits } from "@/lib/db/schema";
import { calculaComanda } from "./preus";
import {
  assignaSessioStripe,
  creaComandaPendent,
  llegeixExhaurits,
  marcaComandaCaducada,
  netejaComandesNoPagades,
} from "./repositori";

vi.mock("./id", async (importOriginal) => {
  const original = await importOriginal<typeof import("./id")>();
  return { ...original, generaIdComanda: vi.fn(original.generaIdComanda) };
});
const { generaIdComanda } = await import("./id");

/**
 * Prova d'integració contra un Postgres de veritat. Només s'executa si
 * `TEST_DATABASE_URL` apunta a una base de dades LOCAL i descartable: aplica la
 * migració i buida les taules a cada prova. Mai no s'ha d'apuntar a Neon.
 *
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5432/nunu_test npm test
 */
const url = process.env.TEST_DATABASE_URL;
const esLocal = (() => {
  if (!url || !URL.canParse(url)) return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
})();
if (url && !esLocal) {
  throw new Error("TEST_DATABASE_URL ha d'apuntar a localhost: les proves buiden les taules.");
}

describe.skipIf(!url)("repositori de comandes (Postgres local)", () => {
  let pool: Pool;
  let db: BaseDeDades;

  const resum = calculaComanda([
    { productId: "ram-terra", midaId: "M", quantitat: 2, comentari: "per a la Marta" },
    { productId: "corona-alsacia", midaId: "S", quantitat: 1, comentari: "" },
  ]);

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

  it("desa la comanda pendent amb les línies i sense dades personals", async () => {
    const id = await creaComandaPendent(db, resum);
    const [comanda] = await db.select().from(comandes).where(eq(comandes.id, id));
    expect(comanda).toMatchObject({
      estat: "Comprat",
      estatPagament: "pendent",
      importProductesCents: 5_500,
      importEnviamentCents: 0,
      importTotalCents: 5_500,
      client: null,
      correu: null,
      stripeSessioId: null,
    });
    const linies = await db
      .select()
      .from(comandaArticles)
      .where(eq(comandaArticles.comandaId, id));
    expect(linies).toHaveLength(2);
    expect(linies.find((l) => l.productId === "ram-terra")).toMatchObject({
      nomProducte: "Ram Terra",
      etiquetaMida: "M",
      preuUnitatCents: 2_000,
      quantitat: 2,
      comentari: "per a la Marta",
    });
  });

  it("reintenta amb un altre número si el generat ja existeix", async () => {
    const primera = await creaComandaPendent(db, resum);
    vi.mocked(generaIdComanda).mockReturnValueOnce(primera);
    const segona = await creaComandaPendent(db, resum);
    expect(segona).not.toBe(primera);
    expect(await db.$count(comandes)).toBe(2);
  });

  it("no deixa cap comanda a mitges si una línia falla", async () => {
    const linia = resum.linies[0]!;
    const repetida = { ...resum, linies: [linia, linia] };
    await expect(creaComandaPendent(db, repetida)).rejects.toThrow();
    expect(await db.$count(comandes)).toBe(0);
    expect(await db.$count(comandaArticles)).toBe(0);
  });

  it("la base de dades rebutja una comanda pagada sense dades del client", async () => {
    const id = await creaComandaPendent(db, resum);
    await expect(
      db.update(comandes).set({ estatPagament: "pagat" }).where(eq(comandes.id, id)),
    ).rejects.toThrow();
    await db
      .update(comandes)
      .set({
        estatPagament: "pagat",
        client: "Marta Ribas",
        correu: "marta@exemple.test",
        telefon: "600000000",
        adreca: "Carrer de prova 1, Vilafranca del Penedès",
      })
      .where(eq(comandes.id, id));
    const [comanda] = await db.select().from(comandes).where(eq(comandes.id, id));
    expect(comanda?.estatPagament).toBe("pagat");
  });

  it("la base de dades rebutja un total que no quadra i quantitats no positives", async () => {
    await expect(
      db.insert(comandes).values({
        id: "NF-AAAAAAAA",
        importProductesCents: 1_000,
        importEnviamentCents: 490,
        importTotalCents: 1,
      }),
    ).rejects.toThrow();
    const id = await creaComandaPendent(db, resum);
    await expect(
      db.insert(comandaArticles).values({
        comandaId: id,
        productId: "ram-neu",
        midaId: "S",
        nomProducte: "Ram Neu",
        etiquetaMida: "S",
        preuUnitatCents: 1_500,
        quantitat: 0,
      }),
    ).rejects.toThrow();
  });

  it("assigna la sessió de Stripe i no permet repetir-la en una altra comanda", async () => {
    const a = await creaComandaPendent(db, resum);
    const b = await creaComandaPendent(db, resum);
    await assignaSessioStripe(db, a, "cs_test_1");
    const [fila] = await db.select().from(comandes).where(eq(comandes.id, a));
    expect(fila?.stripeSessioId).toBe("cs_test_1");
    await expect(assignaSessioStripe(db, b, "cs_test_1")).rejects.toThrow();
  });

  it("només caduca comandes pendents", async () => {
    const id = await creaComandaPendent(db, resum);
    await marcaComandaCaducada(db, id);
    const [fila] = await db.select().from(comandes).where(eq(comandes.id, id));
    expect(fila?.estatPagament).toBe("caducat");
  });

  it("llegeix els productes exhaurits", async () => {
    expect(await llegeixExhaurits(db)).toEqual(new Set());
    await db.insert(ramsExhaurits).values({ productId: "ram-terra" });
    expect(await llegeixExhaurits(db)).toEqual(new Set(["ram-terra"]));
  });
  describe("netejaComandesNoPagades", () => {
    async function envelleix(id: string, dies: number) {
      await db
        .update(comandes)
        .set({ creadaEl: sql`now() - make_interval(days => ${dies})` })
        .where(eq(comandes.id, id));
    }

    it("esborra les pendents i caducades velles, amb les seves línies", async () => {
      const pendent = await creaComandaPendent(db, resum);
      const caducada = await creaComandaPendent(db, resum);
      await marcaComandaCaducada(db, caducada);
      await envelleix(pendent, 31);
      await envelleix(caducada, 45);

      expect(await netejaComandesNoPagades(db)).toBe(2);
      expect(await db.select().from(comandes)).toHaveLength(0);
      expect(await db.select().from(comandaArticles)).toHaveLength(0);
    });

    it("no toca les comandes recents", async () => {
      const recent = await creaComandaPendent(db, resum);
      await envelleix(recent, 29);
      expect(await netejaComandesNoPagades(db)).toBe(0);
      expect(await db.select().from(comandes)).toHaveLength(1);
    });

    it("mai no esborra una comanda pagada, per vella que sigui", async () => {
      const id = await creaComandaPendent(db, resum);
      await db
        .update(comandes)
        .set({
          estatPagament: "pagat",
          pagatEl: new Date(),
          client: "Marta Puig",
          correu: "marta@example.com",
          telefon: "+34600111222",
          adreca: "Carrer Major, 12",
        })
        .where(eq(comandes.id, id));
      await envelleix(id, 400);

      expect(await netejaComandesNoPagades(db)).toBe(0);
      expect(await db.select().from(comandes)).toHaveLength(1);
    });
  });
});
