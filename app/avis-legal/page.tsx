import Link from "next/link";
import { LegalPagina } from "@/components/LegalPagina";
import { TITULAR } from "@/lib/legal";
import { metadataPagina } from "@/lib/seo";

export const metadata = metadataPagina({
  titol: "Avís legal",
  descripcio: "Qui és la titular de Nunu Flowers i com contactar-hi.",
  ruta: "/avis-legal",
});

export default function Page() {
  return (
    <LegalPagina titol="Avís legal">
      <h2>Titular del lloc web</h2>
      <p>Aquest lloc web és propietat de:</p>
      <ul>
        <li>Nom i cognoms: {TITULAR.nom} (nom comercial: {TITULAR.nomComercial})</li>
        <li>NIF: {TITULAR.nif}</li>
        <li>Domicili: {TITULAR.domicili}</li>
        <li>
          Correu electrònic: <a href={`mailto:${TITULAR.correu}`}>{TITULAR.correu}</a>
        </li>
        <li>Telèfon i WhatsApp: {TITULAR.telefon}</li>
        <li>
          Activitat: venda en línia de rams, corones i centres de flor seca, preservada i
          fresca, fets a mà, i encàrrecs a mida per a casaments i esdeveniments.
        </li>
      </ul>

      <h2>Propietat intel·lectual</h2>
      <p>
        Els textos, les fotografies, el logotip i el disseny d’aquesta web són de Nunu Flowers
        o s’usen amb permís. No es poden copiar, distribuir ni transformar sense permís escrit
        de la titular.
      </p>

      <h2>Responsabilitat</h2>
      <p>
        Intentem que la informació de la web sigui exacta i actual. Les fotografies mostren
        composicions fetes a mà: cada peça és única i pot variar lleugerament respecte a la
        imatge. No ens fem responsables dels continguts de webs externes que enllacem.
      </p>

      <h2>Privacitat i condicions de compra</h2>
      <p>
        El tractament de les teves dades és a la <Link href="/privacitat">política de privacitat
        i galetes</Link>. Les regles de compra són a les{" "}
        <Link href="/condicions-de-venda">condicions de venda</Link>.
      </p>

      <h2>Llei aplicable</h2>
      <p>Aquest avís es regeix per la legislació espanyola.</p>
    </LegalPagina>
  );
}
