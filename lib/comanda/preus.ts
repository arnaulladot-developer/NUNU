import { PRODUCTES, type Producte } from "../data";
import { calculaEnviamentCents } from "./enviament";
import type { ArticleSolicitat } from "./validacio";

/**
 * Límit de Bizum a Stripe: de 0,50 a 5.000 € (nunu-arquitectura-produccio.md
 * §3.3). Una comanda per sobre no es podria pagar amb Bizum, així que es
 * rebutja abans de crear res.
 */
export const IMPORT_TOTAL_MAXIM_CENTS = 500_000;

/** Línia de comanda amb el nom i el preu del catàleg en el moment de la compra. */
export interface LiniaComanda {
  productId: string;
  midaId: string;
  nomProducte: string;
  etiquetaMida: string;
  preuUnitatCents: number;
  quantitat: number;
  comentari: string;
}

export interface ResumComanda {
  linies: LiniaComanda[];
  importProductesCents: number;
  importEnviamentCents: number;
  importTotalCents: number;
}

export type MotiuErrorCistella =
  | "producte-desconegut"
  | "mida-desconeguda"
  | "producte-exhaurit"
  | "import-massa-alt";

/** Problema de la cistella que el client pot entendre i arreglar. */
export class ErrorCistella extends Error {
  constructor(
    readonly motiu: MotiuErrorCistella,
    missatge: string,
  ) {
    super(missatge);
    this.name = "ErrorCistella";
  }
}

export interface OpcionsCalcul {
  /** Identificadors de producte que la Núria ha marcat com a exhaurits. */
  exhaurits?: ReadonlySet<string>;
  /** Catàleg; per defecte el real. Es pot passar un altre per provar. */
  catalog?: readonly Producte[];
}

/** Preus del catàleg són en euros; tota la resta del servidor treballa en cèntims. */
function aCents(euros: number): number {
  return Math.round(euros * 100);
}

/**
 * Recalcula la comanda amb els preus del catàleg del servidor. És l'única
 * font de veritat dels imports: res del que envia el navegador hi compta.
 */
export function calculaComanda(
  articles: readonly ArticleSolicitat[],
  { exhaurits = new Set(), catalog = PRODUCTES }: OpcionsCalcul = {},
): ResumComanda {
  const linies = articles.map((article): LiniaComanda => {
    const producte = catalog.find((p) => p.id === article.productId);
    if (!producte) {
      throw new ErrorCistella(
        "producte-desconegut",
        "Un dels productes de la cistella ja no existeix.",
      );
    }
    if (exhaurits.has(producte.id)) {
      throw new ErrorCistella(
        "producte-exhaurit",
        `«${producte.nom}» s'ha exhaurit. Treu-lo de la cistella per continuar.`,
      );
    }
    const mida = producte.mides.find((m) => m.id === article.midaId);
    if (!mida) {
      throw new ErrorCistella(
        "mida-desconeguda",
        `La mida triada de «${producte.nom}» ja no està disponible.`,
      );
    }
    return {
      productId: producte.id,
      midaId: mida.id,
      nomProducte: producte.nom,
      etiquetaMida: mida.etiqueta,
      preuUnitatCents: aCents(mida.preu),
      quantitat: article.quantitat,
      comentari: article.comentari,
    };
  });

  const importProductesCents = linies.reduce(
    (suma, linia) => suma + linia.preuUnitatCents * linia.quantitat,
    0,
  );
  const importEnviamentCents = calculaEnviamentCents(importProductesCents);
  const importTotalCents = importProductesCents + importEnviamentCents;

  if (importTotalCents > IMPORT_TOTAL_MAXIM_CENTS) {
    throw new ErrorCistella(
      "import-massa-alt",
      "La comanda supera els 5.000 €, que és el màxim que es pot pagar en línia. Escriu-nos i ho preparem a mà.",
    );
  }

  return { linies, importProductesCents, importEnviamentCents, importTotalCents };
}
