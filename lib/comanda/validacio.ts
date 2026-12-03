import { z } from "zod";

/** Mateix topall que la cistella del navegador (context/cart.tsx). */
export const QUANTITAT_MAXIMA_PER_LINIA = 20;
export const LINIES_MAXIMES = 30;
export const COMENTARI_LLARGADA_MAXIMA = 500;

/**
 * Cistella tal com arriba del navegador. Només es fia de QUINS productes i
 * mides vol el client i de quantes unitats: el preu mai no entra aquí, es
 * recalcula al servidor (`calculaComanda`). Els camps desconeguts, com un
 * `preu` afegit a mà, es descarten.
 */
const esquemaArticle = z.object({
  productId: z.string().min(1).max(80),
  midaId: z.string().min(1).max(20),
  quantitat: z
    .number()
    .int("La quantitat ha de ser un nombre enter.")
    .min(1, "La quantitat mínima és 1.")
    .max(
      QUANTITAT_MAXIMA_PER_LINIA,
      `La quantitat màxima per línia és ${QUANTITAT_MAXIMA_PER_LINIA}.`,
    ),
  comentari: z.string().trim().max(COMENTARI_LLARGADA_MAXIMA).default(""),
});

export const esquemaCistella = z
  .object({
    articles: z
      .array(esquemaArticle)
      .min(1, "La cistella és buida.")
      .max(LINIES_MAXIMES, `Una comanda pot tenir com a màxim ${LINIES_MAXIMES} línies.`),
  })
  .refine(
    ({ articles }) =>
      new Set(articles.map((a) => `${a.productId}:${a.midaId}`)).size ===
      articles.length,
    { error: "Hi ha el mateix producte i mida en més d'una línia.", path: ["articles"] },
  );

export type CistellaSolicitada = z.infer<typeof esquemaCistella>;
export type ArticleSolicitat = CistellaSolicitada["articles"][number];
