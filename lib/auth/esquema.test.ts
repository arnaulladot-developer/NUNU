import { getTableColumns } from "drizzle-orm";
import { getAuthTables } from "better-auth/db";
import { describe, expect, it } from "vitest";
import * as esquema from "@/lib/db/auth-schema";

/**
 * L'esquema de `lib/db/auth-schema.ts` està escrit a mà a partir del que
 * defineix el paquet. Si una actualització de better-auth afegeix o canvia una
 * columna, aquesta prova falla i diu quina.
 */
describe("esquema de Better Auth", () => {
  const taulesEsperades = getAuthTables({
    emailAndPassword: { enabled: true },
    rateLimit: { enabled: true, storage: "database" },
  });

  it.each(Object.keys(taulesEsperades))("la taula «%s» té totes les columnes que espera el paquet", (nom) => {
    const taula = esquema[nom as keyof typeof esquema];
    expect(taula, `Falta la taula ${nom} a auth-schema.ts`).toBeDefined();
    const columnes = Object.keys(getTableColumns(taula as typeof esquema.user));
    const esperades = Object.keys(taulesEsperades[nom]?.fields ?? {});
    expect(columnes).toEqual(expect.arrayContaining([...esperades, "id"]));
  });

  it("no té cap columna obligatòria que el paquet no sàpiga omplir", () => {
    for (const [nom, definicio] of Object.entries(taulesEsperades)) {
      const taula = esquema[nom as keyof typeof esquema] as typeof esquema.user;
      const esperades = new Set([...Object.keys(definicio.fields), "id"]);
      for (const [clau, columna] of Object.entries(getTableColumns(taula))) {
        if (esperades.has(clau)) continue;
        expect(columna.notNull && !columna.hasDefault, `${nom}.${clau} és obligatòria i el paquet no la coneix`).toBe(false);
      }
    }
  });
});
