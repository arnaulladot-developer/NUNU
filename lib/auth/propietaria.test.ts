import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDeDades } from "@/lib/db";
import { account, session, user } from "@/lib/db/auth-schema";
import * as schema from "@/lib/db/schema";
import { INTENTS_ENTRADA_PER_MINUT, construeixAuth } from "./config";
import { ErrorPropietaria, creaOActualitzaPropietaria } from "./propietaria";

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

const BASE = "http://localhost:3000";
const CORREU = "nuria@example.com";
const CONTRASENYA = "una-contrasenya-molt-llarga-1";

describe.skipIf(!url)("accés de la propietària (Postgres local)", () => {
  let pool: Pool;
  let db: BaseDeDades;
  let auth: ReturnType<typeof construeixAuth>;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 4 });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
    auth = construeixAuth({
      db,
      secret: "k7#Qp2!vN9$xL4@wZ8&rT1^yB6*mH3%cD5",
      baseURL: BASE,
    });
  });

  beforeEach(async () => {
    await db.execute(sql`truncate "user", rate_limit cascade`);
  });

  afterAll(async () => {
    await pool.end();
  });

  const entra = (contrasenya: string, ip = "198.51.100.1") =>
    auth.handler(
      new Request(`${BASE}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE, "x-forwarded-for": ip },
        body: JSON.stringify({ email: CORREU, password: contrasenya }),
      }),
    );

  it("crea el compte i deixa entrar amb la contrasenya correcta", async () => {
    expect(
      await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA }),
    ).toBe("creada");

    const resposta = await entra(CONTRASENYA);
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("set-cookie")).toMatch(/session_token/);
    expect(await db.select().from(session)).toHaveLength(1);
  });

  it("no desa la contrasenya en clar", async () => {
    await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA });
    const [compte] = await db.select().from(account);
    expect(compte?.providerId).toBe("credential");
    expect(compte?.password).toBeTruthy();
    expect(compte?.password).not.toContain(CONTRASENYA);
  });

  it("rebutja una contrasenya incorrecta", async () => {
    await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA });
    expect((await entra("una-altra-contrasenya-llarga")).status).toBe(401);
    expect(await db.select().from(session)).toHaveLength(0);
  });

  it("no deixa registrar-se des de fora", async () => {
    const resposta = await auth.handler(
      new Request(`${BASE}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE },
        body: JSON.stringify({ name: "Intrús", email: "intrus@example.com", password: CONTRASENYA }),
      }),
    );
    expect(resposta.status).toBeGreaterThanOrEqual(400);
    expect(await db.select().from(user)).toHaveLength(0);
  });

  it("bloqueja les peticions d'una IP després de massa intents d'entrada", async () => {
    await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA });
    const estats: number[] = [];
    for (let i = 0; i < INTENTS_ENTRADA_PER_MINUT + 2; i++) {
      estats.push((await entra("incorrecta-incorrecta-1")).status);
    }
    expect(estats.slice(0, INTENTS_ENTRADA_PER_MINUT)).toEqual(Array(INTENTS_ENTRADA_PER_MINUT).fill(401));
    expect(estats.slice(INTENTS_ENTRADA_PER_MINUT)).toEqual([429, 429]);
    // Ni tan sols la contrasenya bona passa mentre dura el bloqueig.
    expect((await entra(CONTRASENYA)).status).toBe(429);
    // Una altra IP no hi queda afectada.
    expect((await entra(CONTRASENYA, "203.0.113.7")).status).toBe(200);
  });

  it("rebutja contrasenyes curtes, correus no vàlids i noms buits", async () => {
    const base = { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA };
    await expect(creaOActualitzaPropietaria(auth, db, { ...base, contrasenya: "curta" })).rejects.toThrow(ErrorPropietaria);
    await expect(creaOActualitzaPropietaria(auth, db, { ...base, correu: "no-es-un-correu" })).rejects.toThrow(/correu/);
    await expect(creaOActualitzaPropietaria(auth, db, { ...base, nom: "  " })).rejects.toThrow(/nom/i);
    expect(await db.select().from(user)).toHaveLength(0);
  });

  it("no crea un segon compte amb un altre correu", async () => {
    await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA });
    await expect(
      creaOActualitzaPropietaria(auth, db, { nom: "Altre", correu: "altre@example.com", contrasenya: CONTRASENYA }),
    ).rejects.toThrow(/només en té un/);
    expect(await db.select().from(user)).toHaveLength(1);
  });

  it("restableix la contrasenya i tanca les sessions antigues", async () => {
    await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA });
    expect((await entra(CONTRASENYA)).status).toBe(200);
    expect(await db.select().from(session)).toHaveLength(1);

    const nova = "contrasenya-nova-i-llarga-2";
    expect(
      await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: nova }),
    ).toBe("contrasenya-restablerta");

    expect(await db.select().from(session)).toHaveLength(0);
    expect((await entra(CONTRASENYA, "203.0.113.20")).status).toBe(401);
    expect((await entra(nova, "203.0.113.21")).status).toBe(200);
    expect(await db.select().from(user).where(eq(user.email, CORREU))).toHaveLength(1);
  });

  it("accepta el correu amb majúscules com el mateix compte", async () => {
    await creaOActualitzaPropietaria(auth, db, { nom: "Núria", correu: CORREU, contrasenya: CONTRASENYA });
    expect(
      await creaOActualitzaPropietaria(auth, db, {
        nom: "Núria",
        correu: CORREU.toUpperCase(),
        contrasenya: "contrasenya-nova-i-llarga-2",
      }),
    ).toBe("contrasenya-restablerta");
    expect(await db.select().from(user)).toHaveLength(1);
  });
});
