import { randomBytes } from "node:crypto";

/**
 * Sense I, O, 0 ni 1: el client llegirà o dictarà aquest número per telèfon.
 * Són 32 símbols, divisor de 256, així que triar-ne un amb `byte & 31` no
 * afavoreix cap lletra.
 */
const ALFABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LLARGADA = 8;

export const FORMAT_ID_COMANDA = /^NF-[A-HJ-NP-Z2-9]{8}$/;

/** Número de comanda, p. ex. «NF-7QXT2M9K». No és seqüencial ni predible. */
export function generaIdComanda(): string {
  const bytes = randomBytes(LLARGADA);
  let sufix = "";
  for (const byte of bytes) sufix += ALFABET[byte & 31];
  return `NF-${sufix}`;
}
