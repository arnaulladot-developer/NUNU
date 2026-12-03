/**
 * Crea el compte de la propietària del panell o en restableix la contrasenya.
 *
 *   npm run propietaria
 *
 * Llegeix `.env.local` (DATABASE_URL_UNPOOLED o DATABASE_URL, BETTER_AUTH_SECRET
 * i SITE_URL), ensenya a quina base de dades escriurà i demana confirmació. La
 * contrasenya es teclegen amb l'eco apagat: no es pot passar per argument, per
 * variable d'entorn ni per canonada, perquè no quedi a l'historial ni a cap
 * registre. Només funciona en un terminal interactiu.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { construeixAuth } from "@/lib/auth/config";
import { ErrorPropietaria, creaOActualitzaPropietaria } from "@/lib/auth/propietaria";
import { llegeixEntornAutenticacio } from "@/lib/env";
import * as schema from "@/lib/db/schema";

try {
  process.loadEnvFile(".env.local");
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

if (!process.stdin.isTTY) {
  console.error("Cal executar-ho en un terminal interactiu: la contrasenya es teclegen aquí.");
  process.exit(1);
}

let eco = true;
const sortida = new Writable({
  write(tros, codificacio, acabat) {
    if (eco) process.stdout.write(tros, codificacio);
    acabat();
  },
});
const lector = createInterface({ input: process.stdin, output: sortida, terminal: true });

function pregunta(text: string, { secret = false } = {}): Promise<string> {
  return new Promise((resolu) => {
    process.stdout.write(text);
    eco = !secret;
    lector.question("", (resposta) => {
      eco = true;
      if (secret) process.stdout.write("\n");
      resolu(resposta);
    });
  });
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url || !URL.canParse(url)) {
    throw new ErrorPropietaria("Falta DATABASE_URL_UNPOOLED (o DATABASE_URL) a .env.local.");
  }
  const { BETTER_AUTH_SECRET, SITE_URL } = llegeixEntornAutenticacio(process.env);
  const destinacio = new URL(url);
  console.log(`Base de dades: ${destinacio.hostname}${destinacio.pathname}`);
  if ((await pregunta("És la base de dades correcta? (s/n) ")).trim().toLowerCase() !== "s") {
    console.log("Cancel·lat. No s'ha escrit res.");
    return;
  }

  const correu = (await pregunta("Correu de la propietària: ")).trim();
  const nom = (await pregunta("Nom [Núria]: ")).trim() || "Núria";
  const contrasenya = await pregunta("Contrasenya (12 caràcters o més): ", { secret: true });
  if (contrasenya !== (await pregunta("Repeteix la contrasenya: ", { secret: true }))) {
    throw new ErrorPropietaria("Les dues contrasenyes no coincideixen.");
  }

  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const db = drizzle(pool, { schema });
    const auth = construeixAuth({ db, secret: BETTER_AUTH_SECRET, baseURL: SITE_URL });
    const resultat = await creaOActualitzaPropietaria(auth, db, { nom, correu, contrasenya });
    console.log(
      resultat === "creada"
        ? "Compte creat. Ja pot entrar a /admin/entrada."
        : "Contrasenya canviada i sessions antigues tancades.",
    );
  } finally {
    await pool.end();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof ErrorPropietaria ? error.message : "No s'ha pogut completar l'operació.");
  if (!(error instanceof ErrorPropietaria)) console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  lector.close();
}
