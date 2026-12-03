import { ErrorCistella, calculaComanda, type ResumComanda } from "./preus";
import { esquemaCistella } from "./validacio";

/**
 * Tot el que fa falta de fora, injectat: la base de dades i Stripe. La ruta
 * `app/api/checkout/route.ts` les connecta de veritat; les proves, amb
 * substituts.
 */
export interface DependenciesCheckout {
  llegeixExhaurits(): Promise<ReadonlySet<string>>;
  creaComandaPendent(resum: ResumComanda): Promise<string>;
  creaSessioPagament(
    comandaId: string,
    resum: ResumComanda,
  ): Promise<{ id: string; url: string }>;
  assignaSessioStripe(comandaId: string, sessioId: string): Promise<void>;
  marcaComandaCaducada(comandaId: string): Promise<void>;
}

export type ResultatCheckout =
  | { ok: true; url: string }
  | { ok: false; estat: 400 | 409 | 500 | 502; missatge: string };

const MISSATGE_ERROR_INTERN =
  "No hem pogut preparar el pagament. No s'ha fet cap càrrec. Torna-ho a provar d'aquí a un moment.";

function registra(context: string, error: unknown): void {
  // Només el missatge: ni l'objecte sencer ni res que pugui dur claus o dades.
  console.error(context, error instanceof Error ? error.message : String(error));
}

/**
 * Pas de la cistella al pagament: valida, recalcula els imports al servidor,
 * desa la comanda pendent i obre la sessió de Stripe. Mai no retorna a qui
 * crida errors interns: només missatges que el client pot entendre.
 */
export async function iniciaCheckout(
  cos: unknown,
  dep: DependenciesCheckout,
): Promise<ResultatCheckout> {
  const cistella = esquemaCistella.safeParse(cos);
  if (!cistella.success) {
    return {
      ok: false,
      estat: 400,
      missatge:
        cistella.error.issues[0]?.message ?? "La cistella no és vàlida.",
    };
  }

  let resum: ResumComanda;
  try {
    resum = calculaComanda(cistella.data.articles, {
      exhaurits: await dep.llegeixExhaurits(),
    });
  } catch (error) {
    if (error instanceof ErrorCistella) {
      return { ok: false, estat: 409, missatge: error.message };
    }
    registra("Checkout: no s'ha pogut calcular la comanda.", error);
    return { ok: false, estat: 500, missatge: MISSATGE_ERROR_INTERN };
  }

  let comandaId: string;
  try {
    comandaId = await dep.creaComandaPendent(resum);
  } catch (error) {
    registra("Checkout: no s'ha pogut desar la comanda.", error);
    return { ok: false, estat: 500, missatge: MISSATGE_ERROR_INTERN };
  }

  let sessio: { id: string; url: string };
  try {
    sessio = await dep.creaSessioPagament(comandaId, resum);
  } catch (error) {
    registra(`Checkout: Stripe no ha creat la sessió de ${comandaId}.`, error);
    try {
      await dep.marcaComandaCaducada(comandaId);
    } catch (errorCaducar) {
      registra(`Checkout: no s'ha pogut caducar ${comandaId}.`, errorCaducar);
    }
    return { ok: false, estat: 502, missatge: MISSATGE_ERROR_INTERN };
  }

  try {
    await dep.assignaSessioStripe(comandaId, sessio.id);
  } catch (error) {
    // No és fatal: el webhook troba la comanda per `client_reference_id`, que
    // Stripe ja té. Es registra perquè algú ho vegi.
    registra(`Checkout: no s'ha pogut lligar la sessió a ${comandaId}.`, error);
  }

  return { ok: true, url: sessio.url };
}
