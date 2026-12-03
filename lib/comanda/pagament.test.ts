import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import type Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDeDades } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { comandes, stripeEsdeveniments } from "@/lib/db/schema";
import {
  ErrorPagament,
  extreuDadesClient,
  formataAdreca,
  processaEsdeveniment,
} from "./pagament";
import { calculaComanda } from "./preus";
import { creaComandaPendent } from "./repositori";

const adreca: Stripe.Address = {
  line1: "Carrer Major, 12",
  line2: "2n 1a",
  city: "Vilafranca del Penedès",
  postal_code: "08720",
  state: "Barcelona",
  country: "ES",
};

interface OpcionsSessio {
  comandaId: string | null;
  importCents: number;
  estatPagament?: "paid" | "unpaid";
  id?: string;
  moneda?: string;
  nom?: string | null;
  telefon?: string | null;
  correu?: string | null;
  destinatari?: string;
  intent?: string | { id: string } | null;
}

/** Només els camps que llegeix el codi; la resta de la sessió de Stripe no hi fa res. */
function sessio({
  comandaId,
  importCents,
  estatPagament = "paid",
  id = "cs_test_1",
  moneda = "eur",
  nom = "Marta Puig",
  telefon = "+34600111222",
  correu = "marta@example.com",
  destinatari = "Marta Puig",
  intent = "pi_test_1",
}: OpcionsSessio): Stripe.Checkout.Session {
  return {
    id,
    client_reference_id: comandaId,
    amount_total: importCents,
    currency: moneda,
    payment_status: estatPagament,
    payment_intent: intent,
    customer_details: { name: nom, email: correu, phone: telefon, address: null },
    collected_information: { shipping_details: { name: destinatari, address: adreca } },
  } as unknown as Stripe.Checkout.Session;
}

function esdeveniment(
  id: string,
  tipus: string,
  objecte: Stripe.Checkout.Session | object,
): Stripe.Event {
  return { id, type: tipus, data: { object: objecte } } as unknown as Stripe.Event;
}

describe("formataAdreca", () => {
  it("escriu l'adreça en una línia", () => {
    expect(formataAdreca("Marta Puig", adreca, "Marta Puig")).toBe(
      "Carrer Major, 12, 2n 1a, 08720 Vilafranca del Penedès, Barcelona, ES",
    );
  });

  it("omet els camps buits", () => {
    expect(
      formataAdreca(
        "Marta Puig",
        { ...adreca, line2: null, state: null },
        "Marta Puig",
      ),
    ).toBe("Carrer Major, 12, 08720 Vilafranca del Penedès, ES");
  });

  it("afegeix el destinatari només quan no és qui paga", () => {
    expect(formataAdreca("Joan Vila", adreca, "Marta Puig")).toMatch(/^Joan Vila — Carrer Major/);
    expect(formataAdreca("marta puig ", adreca, "Marta Puig")).not.toContain("—");
  });
});

describe("extreuDadesClient", () => {
  it("copia nom, correu, telèfon i adreça d'enviament", () => {
    expect(extreuDadesClient(sessio({ comandaId: "NF-AAAAAAAA", importCents: 100 }))).toEqual({
      client: "Marta Puig",
      correu: "marta@example.com",
      telefon: "+34600111222",
      adreca: "Carrer Major, 12, 2n 1a, 08720 Vilafranca del Penedès, Barcelona, ES",
    });
  });

  it("usa l'adreça del pagador si no hi ha adreça d'enviament", () => {
    const base = sessio({ comandaId: "NF-AAAAAAAA", importCents: 100 });
    const senseEnviament = {
      ...base,
      collected_information: null,
      customer_details: { ...base.customer_details, address: adreca },
    } as Stripe.Checkout.Session;
    expect(extreuDadesClient(senseEnviament).adreca).toContain("Carrer Major, 12");
  });

  it("rebutja una sessió sense telèfon i diu què falta", () => {
    expect(() =>
      extreuDadesClient(sessio({ comandaId: "NF-AAAAAAAA", importCents: 100, telefon: " " })),
    ).toThrow(/telèfon/);
  });

  it("rebutja una sessió sense cap adreça", () => {
    const base = sessio({ comandaId: "NF-AAAAAAAA", importCents: 100 });
    const senseAdreca = {
      ...base,
      collected_information: null,
    } as Stripe.Checkout.Session;
    expect(() => extreuDadesClient(senseAdreca)).toThrow(ErrorPagament);
  });
});

/**
 * Prova d'integració contra un Postgres local, com `repositori.test.ts`:
 * només s'executa si `TEST_DATABASE_URL` apunta a localhost, i buida les taules
 * a cada prova.
 */
const url = process.env.TEST_DATABASE_URL;
const esLocal = (() => {
  if (!url || !URL.canParse(url)) return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
})();
if (url && !esLocal) {
  throw new Error("TEST_DATABASE_URL ha d'apuntar a localhost: les proves buiden les taules.");
}

describe.skipIf(!url)("processaEsdeveniment (Postgres local)", () => {
  let pool: Pool;
  let db: BaseDeDades;
  let comandaId: string;

  const resum = calculaComanda([
    { productId: "ram-terra", midaId: "M", quantitat: 2, comentari: "" },
  ]);
  const importCents = resum.importTotalCents;

  const llegeix = async () => {
    const [fila] = await db.select().from(comandes).where(eq(comandes.id, comandaId));
    if (!fila) throw new Error("La comanda de prova no existeix.");
    return fila;
  };
  const quantsEsdeveniments = async () =>
    (await db.select().from(stripeEsdeveniments)).length;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 4 });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await db.execute(sql`truncate comandes, rams_exhaurits, stripe_esdeveniments cascade`);
    comandaId = await creaComandaPendent(db, resum);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("marca la comanda com a pagada i hi copia les dades del client", async () => {
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment("evt_1", "checkout.session.completed", sessio({ comandaId, importCents })),
    );
    expect(resultat).toEqual({ tipus: "pagada", comandaId });

    const comanda = await llegeix();
    expect(comanda).toMatchObject({
      estatPagament: "pagat",
      estat: "Comprat",
      client: "Marta Puig",
      correu: "marta@example.com",
      telefon: "+34600111222",
      stripeSessioId: "cs_test_1",
      stripePagamentId: "pi_test_1",
    });
    expect(comanda.pagatEl).toBeInstanceOf(Date);
    expect(comanda.adreca).toContain("Vilafranca del Penedès");
  });

  it("accepta el payment_intent com a objecte expandit", async () => {
    await processaEsdeveniment(
      db,
      esdeveniment(
        "evt_1",
        "checkout.session.completed",
        sessio({ comandaId, importCents, intent: { id: "pi_obj" } }),
      ),
    );
    expect((await llegeix()).stripePagamentId).toBe("pi_obj");
  });

  it("no processa dues vegades el mateix avís", async () => {
    const avis = esdeveniment("evt_1", "checkout.session.completed", sessio({ comandaId, importCents }));
    await processaEsdeveniment(db, avis);
    const primeraData = (await llegeix()).pagatEl;

    expect(await processaEsdeveniment(db, avis)).toEqual({ tipus: "duplicat" });
    expect((await llegeix()).pagatEl).toEqual(primeraData);
    expect(await quantsEsdeveniments()).toBe(1);
  });

  it("amb dos avisos iguals alhora només en processa un", async () => {
    const avis = esdeveniment("evt_1", "checkout.session.completed", sessio({ comandaId, importCents }));
    const resultats = await Promise.all([
      processaEsdeveniment(db, avis),
      processaEsdeveniment(db, avis),
    ]);
    expect(resultats.map((r) => r.tipus).sort()).toEqual(["duplicat", "pagada"]);
    expect(await quantsEsdeveniments()).toBe(1);
  });

  it("deixa la comanda pendent si el pagament és asíncron i el confirma més tard", async () => {
    const pendent = await processaEsdeveniment(
      db,
      esdeveniment(
        "evt_1",
        "checkout.session.completed",
        sessio({ comandaId, importCents, estatPagament: "unpaid" }),
      ),
    );
    expect(pendent).toEqual({ tipus: "pagament-pendent", comandaId });
    expect((await llegeix()).estatPagament).toBe("pendent");

    const pagada = await processaEsdeveniment(
      db,
      esdeveniment("evt_2", "checkout.session.async_payment_succeeded", sessio({ comandaId, importCents })),
    );
    expect(pagada).toEqual({ tipus: "pagada", comandaId });
    expect((await llegeix()).estatPagament).toBe("pagat");
  });

  it("no canvia la comanda quan el pagament asíncron falla", async () => {
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment(
        "evt_1",
        "checkout.session.async_payment_failed",
        sessio({ comandaId, importCents, estatPagament: "unpaid" }),
      ),
    );
    expect(resultat).toEqual({ tipus: "pagament-fallit", comandaId });
    expect((await llegeix()).estatPagament).toBe("pendent");
  });

  it("caduca la comanda quan la sessió expira", async () => {
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment(
        "evt_1",
        "checkout.session.expired",
        sessio({ comandaId, importCents, estatPagament: "unpaid" }),
      ),
    );
    expect(resultat).toEqual({ tipus: "caducada", comandaId });
    expect((await llegeix()).estatPagament).toBe("caducat");
  });

  it("accepta un pagament que arriba després que la comanda hagi caducat", async () => {
    await processaEsdeveniment(
      db,
      esdeveniment("evt_1", "checkout.session.expired", sessio({ comandaId, importCents })),
    );
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment("evt_2", "checkout.session.completed", sessio({ comandaId, importCents })),
    );
    expect(resultat).toEqual({ tipus: "pagada", comandaId });
    expect((await llegeix()).estatPagament).toBe("pagat");
  });

  it("no caduca una comanda que ja està pagada", async () => {
    await processaEsdeveniment(
      db,
      esdeveniment("evt_1", "checkout.session.completed", sessio({ comandaId, importCents })),
    );
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment("evt_2", "checkout.session.expired", sessio({ comandaId, importCents })),
    );
    expect(resultat).toEqual({ tipus: "sense-efecte", motiu: "estat-final", comandaId });
    expect((await llegeix()).estatPagament).toBe("pagat");
  });

  it("no sobreescriu les dades d'una comanda ja pagada", async () => {
    await processaEsdeveniment(
      db,
      esdeveniment("evt_1", "checkout.session.completed", sessio({ comandaId, importCents })),
    );
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment(
        "evt_2",
        "checkout.session.async_payment_succeeded",
        sessio({ comandaId, importCents, nom: "Una altra persona", id: "cs_test_2" }),
      ),
    );
    expect(resultat).toEqual({ tipus: "sense-efecte", motiu: "estat-final", comandaId });
    expect(await llegeix()).toMatchObject({ client: "Marta Puig", stripeSessioId: "cs_test_1" });
  });

  it("no dóna la comanda per pagada si l'import cobrat no coincideix, i deixa reintentar", async () => {
    const dolent = esdeveniment(
      "evt_1",
      "checkout.session.completed",
      sessio({ comandaId, importCents: importCents - 100 }),
    );
    await expect(processaEsdeveniment(db, dolent)).rejects.toThrow(ErrorPagament);
    expect((await llegeix()).estatPagament).toBe("pendent");
    // L'avís no es queda registrat com a processat: Stripe el reintentarà.
    expect(await quantsEsdeveniments()).toBe(0);
  });

  it("rebutja una moneda que no és l'euro", async () => {
    await expect(
      processaEsdeveniment(
        db,
        esdeveniment(
          "evt_1",
          "checkout.session.completed",
          sessio({ comandaId, importCents, moneda: "usd" }),
        ),
      ),
    ).rejects.toThrow(ErrorPagament);
    expect((await llegeix()).estatPagament).toBe("pendent");
  });

  it("no marca la comanda com a pagada si falten les dades del client", async () => {
    await expect(
      processaEsdeveniment(
        db,
        esdeveniment(
          "evt_1",
          "checkout.session.completed",
          sessio({ comandaId, importCents, correu: null }),
        ),
      ),
    ).rejects.toThrow(/correu/);
    expect((await llegeix()).estatPagament).toBe("pendent");
    expect(await quantsEsdeveniments()).toBe(0);
  });

  it("registra i ignora l'avís d'una comanda que no existeix", async () => {
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment(
        "evt_1",
        "checkout.session.completed",
        sessio({ comandaId: "NF-ZZZZZZZZ", importCents }),
      ),
    );
    expect(resultat).toEqual({
      tipus: "sense-efecte",
      motiu: "comanda-desconeguda",
      comandaId: "NF-ZZZZZZZZ",
    });
    expect(await quantsEsdeveniments()).toBe(1);
  });

  it("ignora una sessió sense client_reference_id", async () => {
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment("evt_1", "checkout.session.completed", sessio({ comandaId: null, importCents })),
    );
    expect(resultat).toMatchObject({ tipus: "sense-efecte", motiu: "comanda-desconeguda" });
  });

  it("ignora els tipus d'avís que no ens afecten", async () => {
    const resultat = await processaEsdeveniment(
      db,
      esdeveniment("evt_1", "customer.created", { id: "cus_1" }),
    );
    expect(resultat).toEqual({ tipus: "ignorat" });
    expect(await quantsEsdeveniments()).toBe(1);
  });
});
