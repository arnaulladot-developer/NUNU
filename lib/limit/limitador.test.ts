import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDeDades } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { limitPeticions } from "@/lib/db/schema";
import { comprovaLimit } from "./limitador";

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

describe.skipIf(!url)("límit de peticions (Postgres local)", () => {
  let pool: Pool;
  let db: BaseDeDades;
  const opcions = { clau: "prova:a", maxim: 3, finestraSegons: 60 };

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 8 });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await db.execute(sql`truncate limit_peticions`);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("deixa passar fins al màxim i després bloqueja amb el temps que falta", async () => {
    const resultats = [];
    for (let i = 0; i < 5; i++) resultats.push(await comprovaLimit(db, opcions));

    expect(resultats.map((r) => r.permesa)).toEqual([true, true, true, false, false]);
    expect(resultats[3]?.reintentarEnSegons).toBeGreaterThan(0);
    expect(resultats[3]?.reintentarEnSegons).toBeLessThanOrEqual(60);
  });

  it("no barreja claus diferents", async () => {
    for (let i = 0; i < 4; i++) await comprovaLimit(db, opcions);
    expect((await comprovaLimit(db, opcions)).permesa).toBe(false);
    expect((await comprovaLimit(db, { ...opcions, clau: "prova:b" })).permesa).toBe(true);
  });

  it("torna a deixar passar quan s'acaba la finestra", async () => {
    for (let i = 0; i < 4; i++) await comprovaLimit(db, opcions);
    expect((await comprovaLimit(db, opcions)).permesa).toBe(false);

    await db
      .update(limitPeticions)
      .set({ finestraInici: sql`now() - interval '61 seconds'` })
      .where(eq(limitPeticions.clau, opcions.clau));

    expect((await comprovaLimit(db, opcions)).permesa).toBe(true);
    const [fila] = await db.select().from(limitPeticions).where(eq(limitPeticions.clau, opcions.clau));
    expect(fila?.comptador).toBe(1);
  });

  it("amb moltes peticions simultànies en deixa passar exactament el màxim", async () => {
    const resultats = await Promise.all(
      Array.from({ length: 20 }, () => comprovaLimit(db, opcions)),
    );
    expect(resultats.filter((r) => r.permesa)).toHaveLength(opcions.maxim);
  });

  it("esborra les files d'un dia enrere quan s'obre una finestra nova", async () => {
    await db.insert(limitPeticions).values({
      clau: "prova:vella",
      comptador: 7,
      finestraInici: sql`now() - interval '2 days'`,
    });
    await comprovaLimit(db, { ...opcions, clau: "prova:nova" });
    const claus = (await db.select().from(limitPeticions)).map((f) => f.clau);
    expect(claus).toEqual(["prova:nova"]);
  });
});
