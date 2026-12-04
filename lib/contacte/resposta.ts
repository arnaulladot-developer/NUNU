/**
 * Enllaç «mailto:» per respondre una sol·licitud des del panell.
 *
 * El correu surt d'un formulari públic i una adreça vàlida pot dur `?` o `&`
 * (`a?bcc=altre@exemple.cat` ho és): sense codificar-la, aquests caràcters
 * s'interpretarien com a paràmetres del «mailto:» i afegirien destinataris a
 * la resposta de la Núria. Per això l'adreça va sempre codificada.
 */
export function adrecaRespondre(correu: string, tipus: string): string {
  const assumpte = `Resposta a la teva sol·licitud de ${tipus.toLowerCase()}`;
  return `mailto:${encodeURIComponent(correu)}?subject=${encodeURIComponent(assumpte)}`;
}
