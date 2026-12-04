"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { ErrorNoAutoritzat, requereixSessio } from "@/lib/auth/sessio";
import { executaCanviEstat, executaExhaurit, type ResultatAccio } from "@/lib/comanda/accions-admin";
import { executaEsborraSollicitud, executaEstatSollicitud } from "@/lib/contacte/accions-admin";
import { baseDeDades } from "@/lib/db";
import { headers } from "next/headers";

/**
 * Accions del panell. Són rutes públiques de debò (qualsevol pot enviar-hi una
 * petició), així que cada una comprova la sessió abans de tocar res i no
 * retorna mai detalls interns.
 */

const SENSE_SESSIO: ResultatAccio = {
  ok: false,
  missatge: "La sessió ha caducat. Torna a entrar per continuar.",
};
const ERROR_GENERIC: ResultatAccio = {
  ok: false,
  missatge: "No s'ha pogut desar el canvi. Torna-ho a provar d'aquí a una estona.",
};

async function ambSessio(accio: () => Promise<ResultatAccio>): Promise<ResultatAccio> {
  try {
    await requereixSessio();
  } catch (error) {
    if (error instanceof ErrorNoAutoritzat) return SENSE_SESSIO;
    console.error("Panell: no s'ha pogut comprovar la sessió.", error instanceof Error ? error.message : String(error));
    return ERROR_GENERIC;
  }
  try {
    const resultat = await accio();
    if (resultat.ok) revalidatePath("/admin");
    return resultat;
  } catch (error) {
    console.error("Panell: ha fallat una acció.", error instanceof Error ? error.message : String(error));
    return ERROR_GENERIC;
  }
}

export async function canviaEstatAccio(comandaId: string, estat: string): Promise<ResultatAccio> {
  return ambSessio(() => executaCanviEstat(baseDeDades(), { comandaId, estat }));
}

export async function estableixExhauritAccio(
  productId: string,
  exhaurit: boolean,
): Promise<ResultatAccio> {
  return ambSessio(() => executaExhaurit(baseDeDades(), { productId, exhaurit }));
}

export async function canviaEstatSollicitudAccio(id: number, estat: string): Promise<ResultatAccio> {
  return ambSessio(() => executaEstatSollicitud(baseDeDades(), { id, estat }));
}

export async function esborraSollicitudAccio(id: number): Promise<ResultatAccio> {
  return ambSessio(() => executaEsborraSollicitud(baseDeDades(), { id }));
}

export async function sortirAccio(): Promise<void> {
  try {
    await auth().api.signOut({ headers: await headers() });
  } catch (error) {
    console.error("Panell: no s'ha pogut tancar la sessió.", error instanceof Error ? error.message : String(error));
  }
}
