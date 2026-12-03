import { CONTACTE } from "@/lib/data";

/**
 * Dades d'identificació de qui ven. Són obligatòries a l'avís legal (LSSI-CE)
 * i es reaprofiten a la privacitat i a les condicions de venda: viuen aquí,
 * en un sol lloc, perquè un canvi (adreça, correu) no s'hagi de repetir a
 * tres pàgines.
 */
export const TITULAR = {
  nom: "Núria Roura Ortega",
  nomComercial: "Nunu Flowers",
  nif: "40373962S",
  domicili: "Carrer Major, 235, 17190 Salt (Girona)",
  correu: CONTACTE.correu,
  telefon: CONTACTE.telefon,
} as const;

/** Mateix criteri per a les tres pàgines: data de l'última revisió del text. */
export const ACTUALITZAT_EL = "3 de desembre de 2026";

export const PAGINES_LEGALS = [
  { ruta: "/avis-legal", nom: "Avís legal" },
  { ruta: "/privacitat", nom: "Privacitat i galetes" },
  { ruta: "/condicions-de-venda", nom: "Condicions de venda" },
] as const;

const LLETRES_DNI = "TRWAGMYFPDXBNJZSQVHLCKE";

/** Comprova la lletra d'un DNI (8 xifres + lletra): evita un error de teclejat. */
export function esDniValid(valor: string): boolean {
  const coincidencia = /^(\d{8})([A-Z])$/.exec(valor);
  if (!coincidencia) return false;
  return LLETRES_DNI[Number(coincidencia[1]) % 23] === coincidencia[2];
}
