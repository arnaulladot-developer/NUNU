import Link from "next/link";
import { LegalPagina } from "@/components/LegalPagina";
import { COST_ENVIAMENT_CENTS, LLINDAR_ENVIAMENT_GRATUIT_CENTS } from "@/lib/comanda/enviament";
import { TITULAR } from "@/lib/legal";
import { metadataPagina } from "@/lib/seo";

export const metadata = metadataPagina({
  titol: "Condicions de venda",
  descripcio: "Preus, pagament, enviament, devolucions i garantia de les compres a Nunu Flowers.",
  ruta: "/condicions-de-venda",
});

const euros = new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR" });

export default function Page() {
  return (
    <LegalPagina titol="Condicions de venda">
      <h2>1. Qui ven</h2>
      <p>
        {TITULAR.nomComercial}, de {TITULAR.nom}. Les dades d’identificació són a l’<Link href="/avis-legal">avís legal</Link>.
      </p>

      <h2>2. Productes i preus</h2>
      <p>
        Tot es fa a mà i per encàrrec. Cada peça és única i pot variar lleugerament respecte a
        la fotografia segons la disponibilitat de les flors i dels elements naturals. Els preus
        són en euros i inclouen l’IVA.
      </p>

      <h2>3. Comanda i pagament</h2>
      <p>
        Pagues a la pàgina segura de Stripe, amb targeta o amb un altre mètode que t’ofereixi
        allà. Nosaltres no veiem ni guardem les dades de la targeta. En acabar el pagament veus
        el número de comanda: guarda’l, perquè amb aquest número i el teu correu pots seguir la
        comanda a «Seguiment de la comanda».
      </p>

      <h2>4. Preparació i enviament</h2>
      <p>
        Preparem cada comanda a mà i l’enviem tan aviat com podem. Te la lliurem com a màxim
        en 30 dies des que fas la comanda. Enviem a Espanya.
      </p>
      <p>
        L’enviament costa {euros.format(COST_ENVIAMENT_CENTS / 100)} i és gratuït a partir de{" "}
        {euros.format(LLINDAR_ENVIAMENT_GRATUIT_CENTS / 100)} de productes.
      </p>

      <h2>5. Dret de desistiment (14 dies)</h2>
      <p>
        Tens 14 dies naturals des que reps la comanda per desistir de la compra sense donar cap
        motiu. Avisa’ns per escrit a{" "}
        <a href={`mailto:${TITULAR.correu}`}>{TITULAR.correu}</a> i torna’ns el producte en bon
        estat a {TITULAR.domicili}. Els costos de la devolució són a càrrec teu. Et retornarem
        l’import, amb el mateix mètode de pagament, en 14 dies naturals des que ens avisis.
      </p>
      <p>
        No es pot desistir de les compres de productes fets segons les teves especificacions o
        clarament personalitzats, ni dels productes que es deterioren o caduquen ràpidament,
        com els rams de flor fresca.
      </p>

      <h2>6. Garantia legal</h2>
      <p>
        Els productes tenen una garantia legal de conformitat de 3 anys. Les flors i els
        elements naturals evolucionen amb el temps: que canviïn lleugerament de color o de
        forma no és un defecte. Si reps un producte danyat o que no és el que vas comprar,
        escriu-nos amb una foto i ho solucionarem.
      </p>

      <h2>7. Reclamacions</h2>
      <p>
        Escriu-nos a <a href={`mailto:${TITULAR.correu}`}>{TITULAR.correu}</a> o al WhatsApp{" "}
        {TITULAR.telefon} i et respondrem en 30 dies com a molt. Si ho demanes, et facilitem el
        full de reclamació.
      </p>

      <h2>8. Llei aplicable</h2>
      <p>
        Aquestes condicions es regeixen per la legislació espanyola. Com a consumidor, mantens
        els drets irrenunciables que et reconeix la llei del teu lloc de residència.
      </p>
    </LegalPagina>
  );
}
