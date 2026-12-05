import { createHmac } from "node:crypto";

/**
 * IP del visitant a partir de les capçaleres. Cada host posa la seva i només
 * és fiable la que el mateix host sobreescriu: una capçalera que el visitant
 * pot enviar (com `x-forwarded-for` en alguns hosts) es pot falsificar per
 * saltar-se el límit. L'ordre de la llista va de més a menys fiable. El host
 * definitiu és Netlify, que envia `x-nf-client-connection-ip` a cada petició i
 * és l'única capçalera que garanteix; per això va la primera i les altres
 * només compten fora de Netlify (desenvolupament local i proves).
 */
const CAPCALERES_IP = [
  "x-nf-client-connection-ip", // Netlify
  "x-vercel-forwarded-for", // Vercel
  "cf-connecting-ip", // Cloudflare
  "x-real-ip",
  "x-forwarded-for",
] as const;

export function ipDelVisitant(capcaleres: Headers): string {
  for (const nom of CAPCALERES_IP) {
    const valor = capcaleres.get(nom)?.split(",")[0]?.trim();
    if (valor) return valor;
  }
  // Sense cap capçalera, tots els visitants comparteixen la mateixa clau: el
  // límit és més estricte, però no desapareix.
  return "desconeguda";
}

/**
 * Empremta de la IP per a la clau del límit. Amb HMAC i un secret, perquè una
 * IP (només 2^32 possibles en IPv4) es podria recuperar d'un hash sense secret;
 * així la base de dades no guarda cap IP llegible.
 */
export function empremtaIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32);
}
