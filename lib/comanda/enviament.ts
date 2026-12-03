/**
 * Regles d'enviament. Són VALORS DE TREBALL, no confirmats per la Núria
 * (brief.md §1: «gratuït a partir de 45 €, 4,90 € per sota»). Viuen en un
 * sol lloc perquè, quan els confirmi o els canviï, sigui un canvi d'una línia
 * i els tests el reflecteixin.
 *
 * Pendent: preu i termini per a Balears i Canàries. Aquest càlcul aplica la
 * mateixa regla a tot el territori; no s'ha d'activar el cobrament fora de la
 * península sense decidir-ho.
 */

/** A partir d'aquest import dels productes, l'enviament és gratuït. */
export const LLINDAR_ENVIAMENT_GRATUIT_CENTS = 4_500;

/** Cost d'enviament per sota del llindar. */
export const COST_ENVIAMENT_CENTS = 490;

export function calculaEnviamentCents(importProductesCents: number): number {
  return importProductesCents >= LLINDAR_ENVIAMENT_GRATUIT_CENTS
    ? 0
    : COST_ENVIAMENT_CENTS;
}
