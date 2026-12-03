import "server-only";
import { headers } from "next/headers";
import { auth } from "./index";

/**
 * Sessió de la propietària. Cada pàgina i cada acció del panell la comprova
 * pel seu compte: no es confia en què la pàgina d'entrada ja hagi filtrat, ni
 * en una redirecció prèvia. Com que no hi ha registre públic, qualsevol
 * sessió vàlida és la seva.
 */

export class ErrorNoAutoritzat extends Error {
  constructor() {
    super("No hi ha cap sessió oberta.");
    this.name = "ErrorNoAutoritzat";
  }
}

export async function sessioActual() {
  // Primer les capçaleres: llegir-les és el que fa que Next.js tracti la
  // pàgina com a dinàmica i no intenti generar-la en el build, on no hi ha
  // ni variables d'entorn ni base de dades.
  const capcaleres = await headers();
  return auth().api.getSession({ headers: capcaleres });
}

/** Per a les accions de servidor: llança si no hi ha sessió. */
export async function requereixSessio() {
  const sessio = await sessioActual();
  if (!sessio) throw new ErrorNoAutoritzat();
  return sessio;
}
