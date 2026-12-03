/**
 * Enviament de correu amb l'API de Resend, per HTTP directe: una sola crida
 * no justifica una dependència. `peticio` es pot substituir a les proves.
 */

const ADRECA_API = "https://api.resend.com/emails";
const TEMPS_MAXIM_MS = 8_000;

export class ErrorCorreu extends Error {
  constructor(missatge: string) {
    super(missatge);
    this.name = "ErrorCorreu";
  }
}

export interface Correu {
  a: string;
  assumpte: string;
  text: string;
  /** Qui rep la resposta si el destinatari prem «Respondre». */
  respondreA?: string;
}

export interface ConfiguracioResend {
  clau: string;
  remitent: string;
  peticio?: typeof fetch;
}

function nomDelError(cos: unknown): string | null {
  if (typeof cos !== "object" || cos === null || !("name" in cos)) return null;
  const { name } = cos;
  return typeof name === "string" ? name : null;
}

/**
 * Envia un correu i retorna l'identificador que dona Resend. Si falla, llança
 * un `ErrorCorreu` amb l'estat i el tipus d'error de Resend, però mai amb el
 * contingut del correu: pot dur dades del client i no ha d'anar als registres.
 */
export async function enviaCorreu(
  correu: Correu,
  { clau, remitent, peticio = fetch }: ConfiguracioResend,
): Promise<string> {
  let resposta: Response;
  try {
    resposta = await peticio(ADRECA_API, {
      method: "POST",
      headers: { Authorization: `Bearer ${clau}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: remitent,
        to: [correu.a],
        subject: correu.assumpte,
        text: correu.text,
        ...(correu.respondreA ? { reply_to: correu.respondreA } : {}),
      }),
      signal: AbortSignal.timeout(TEMPS_MAXIM_MS),
    });
  } catch (error) {
    throw new ErrorCorreu(
      `No s'ha pogut connectar amb Resend: ${error instanceof Error ? error.name : "error desconegut"}.`,
    );
  }

  let cos: unknown = null;
  try {
    cos = await resposta.json();
  } catch {
    // Sense cos JSON, només es pot parlar de l'estat HTTP.
  }

  if (!resposta.ok) {
    const tipus = nomDelError(cos);
    throw new ErrorCorreu(`Resend ha respost ${resposta.status}${tipus ? ` (${tipus})` : ""}.`);
  }

  const id = typeof cos === "object" && cos !== null && "id" in cos ? (cos as { id: unknown }).id : null;
  if (typeof id !== "string") throw new ErrorCorreu("Resend no ha retornat l'identificador del correu.");
  return id;
}
