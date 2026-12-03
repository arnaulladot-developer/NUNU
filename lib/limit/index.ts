import "server-only";
import { baseDeDades } from "@/lib/db";
import { entornAutenticacio } from "@/lib/env";
import { empremtaIp, ipDelVisitant } from "./ip";
import { comprovaLimit, type ResultatLimit } from "./limitador";

/**
 * Límit per visitant per a una acció pública. `ambit` separa els comptadors
 * (un visitant que consulta el seguiment no gasta el límit del checkout).
 * Usa `BETTER_AUTH_SECRET` per fer l'empremta de la IP: en producció sempre hi
 * és, i evita demanar un secret més.
 */
export function limitaVisitant(
  ambit: string,
  capcaleres: Headers,
  opcions: { maxim: number; finestraSegons: number },
): Promise<ResultatLimit> {
  const { BETTER_AUTH_SECRET } = entornAutenticacio();
  const clau = `${ambit}:${empremtaIp(ipDelVisitant(capcaleres), BETTER_AUTH_SECRET)}`;
  return comprovaLimit(baseDeDades(), { clau, ...opcions });
}
