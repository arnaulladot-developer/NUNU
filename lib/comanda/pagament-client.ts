/**
 * Pas de la cistella al pagament, des del navegador (ADR-021, pas 5): envia la
 * cistella a `/api/checkout` i retorna l'adreça de Stripe on s'ha de dur el
 * client. No envia cap preu: el servidor els recalcula tots.
 *
 * Viu fora del component perquè es pugui provar sense navegador: `fetch` es
 * pot substituir.
 */

export interface ArticleCistellaEnviat {
  productId: string;
  midaId: string;
  quantitat: number;
  comentari: string;
}

export type ResultatInici = { ok: true; url: string } | { ok: false; missatge: string };

export const MISSATGE_ERROR_PAGAMENT =
  "No hem pogut preparar el pagament. No s'ha fet cap càrrec. Torna-ho a provar d'aquí a un moment.";

/**
 * Només es deixa sortir cap al domini de pagament de Stripe. Si el servidor
 * retornés qualsevol altra adreça, no s'hi va: seria un error o un atac, i en
 * cap cas un lloc on enviar el client amb el nostre nom.
 */
const DOMINI_PAGAMENT = "checkout.stripe.com";

export function esAdrecaDePagament(valor: unknown): valor is string {
  if (typeof valor !== "string" || !URL.canParse(valor)) return false;
  const adreca = new URL(valor);
  return adreca.protocol === "https:" && adreca.hostname === DOMINI_PAGAMENT;
}

function missatgeDelServidor(cos: unknown): string | null {
  if (typeof cos !== "object" || cos === null || !("error" in cos)) return null;
  const { error } = cos;
  return typeof error === "string" && error.trim() !== "" ? error : null;
}

export async function iniciaPagament(
  articles: readonly ArticleCistellaEnviat[],
  peticio: typeof fetch = fetch,
): Promise<ResultatInici> {
  let resposta: Response;
  try {
    resposta = await peticio("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articles: articles.map(({ productId, midaId, quantitat, comentari }) => ({
          productId,
          midaId,
          quantitat,
          comentari,
        })),
      }),
    });
  } catch {
    return {
      ok: false,
      missatge:
        "No hem pogut connectar amb la botiga. Comprova la connexió i torna-ho a provar. No s'ha fet cap càrrec.",
    };
  }

  let cos: unknown = null;
  try {
    cos = await resposta.json();
  } catch {
    // Una resposta que no és JSON es tracta com un error genèric, més avall.
  }

  if (!resposta.ok) {
    return { ok: false, missatge: missatgeDelServidor(cos) ?? MISSATGE_ERROR_PAGAMENT };
  }

  const url =
    typeof cos === "object" && cos !== null && "url" in cos ? (cos as { url: unknown }).url : null;
  if (!esAdrecaDePagament(url)) {
    return { ok: false, missatge: MISSATGE_ERROR_PAGAMENT };
  }
  return { ok: true, url };
}
