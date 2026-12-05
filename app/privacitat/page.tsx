import { LegalPagina } from "@/components/LegalPagina";
import { TITULAR } from "@/lib/legal";
import { metadataPagina } from "@/lib/seo";

export const metadata = metadataPagina({
  titol: "Privacitat i galetes",
  descripcio: "Quines dades recull Nunu Flowers, per què, qui les rep i quins drets tens.",
  ruta: "/privacitat",
});

export default function Page() {
  return (
    <LegalPagina titol="Privacitat i galetes">
      <h2>Qui és la responsable</h2>
      <p>
        {TITULAR.nom} (Nunu Flowers), NIF {TITULAR.nif}, domicili {TITULAR.domicili}, correu{" "}
        <a href={`mailto:${TITULAR.correu}`}>{TITULAR.correu}</a>.
      </p>

      <h2>Quines dades recollim i per què</h2>
      <ul>
        <li>
          <strong>Per gestionar la teva comanda:</strong> nom, adreça d’enviament, correu
          electrònic, telèfon i el contingut de la comanda. Les escrius a la pàgina de pagament
          de Stripe. Base legal: execució del contracte de compra.
        </li>
        <li>
          <strong>Per respondre els teus missatges i encàrrecs a mida</strong> (formulari de
          contacte, correu o WhatsApp): el teu correu o telèfon i el que ens expliques, com el
          tipus d’acte, la data i el lloc. Els missatges del formulari es desen al panell privat
          de la Núria, on els llegeix i els respon. Base legal: les teves mesures
          precontractuals o el teu consentiment, segons el cas.
        </li>
        <li>
          <strong>Per complir les obligacions fiscals i comptables:</strong> les dades de les
          factures o dels rebuts. Base legal: obligació legal.
        </li>
        <li>
          <strong>Per protegir la web d’abusos:</strong> comptem les peticions que fa cada
          visitant amb una empremta de l’adreça IP, que no permet recuperar-la, i la neteja
          periòdicament. Base legal: interès legítim a mantenir la web segura.
        </li>
      </ul>
      <p>
        No fem servir les teves dades per enviar publicitat ni les cedim per a màrqueting. Si
        en un futur enviem butlletins, et demanarem abans el consentiment.
      </p>

      <h2>Qui rep les dades</h2>
      <ul>
        <li>L’empresa de transport que lliura la comanda.</li>
        <li>
          El proveïdor de correu (Resend), que avisa la Núria per correu quan arriba un missatge
          del formulari de contacte.
        </li>
        <li>
          Stripe, que cobra el pagament. Nosaltres no veiem ni guardem el número de la targeta.
        </li>
        <li>
          Els proveïdors tecnològics que fan funcionar la web: l’allotjament (Netlify), les
          peticions del qual es poden processar en servidors dels Estats Units, i la base de
          dades (Neon), que és a Frankfurt, dins la Unió Europea.
        </li>
        <li>La gestoria i les administracions públiques, quan la llei ho exigeix.</li>
      </ul>
      <p>
        Alguns d’aquests proveïdors poden tractar dades fora de l’Espai Econòmic Europeu. En
        aquest cas, ho fan amb garanties adequades, com les clàusules contractuals tipus de la
        Comissió Europea o una decisió d’adequació.
      </p>

      <h2>Quant de temps les guardem</h2>
      <p>
        Les dades de la comanda i de la factura, el temps que exigeixin les obligacions fiscals
        i mercantils. Els missatges sense comanda, fins que s’hagi resolt la teva consulta i,
        com a molt, un any: passat aquest temps s’esborren sols.
      </p>

      <h2>Quins drets tens</h2>
      <p>
        Pots demanar l’accés a les teves dades, la rectificació, la supressió, l’oposició, la
        limitació del tractament i la portabilitat. Escriu-nos a{" "}
        <a href={`mailto:${TITULAR.correu}`}>{TITULAR.correu}</a> amb una còpia del document
        d’identitat. Et respondrem en un mes com a molt.
      </p>
      <p>
        Si creus que no hem tractat bé les teves dades, pots reclamar davant l’Agència Espanyola
        de Protecció de Dades (aepd.es).
      </p>

      <h2>Galetes i emmagatzematge al teu dispositiu</h2>
      <p>
        Aquesta web guarda al teu navegador, i no en un servidor, el contingut de la teva
        cistella perquè no es perdi si tanques la pestanya. És emmagatzematge tècnic
        imprescindible per al servei que demanes: no serveix per seguir-te, no es comparteix
        amb ningú i no cal que l’acceptis. Pots esborrar-lo en qualsevol moment des de la
        configuració del navegador.
      </p>
      <p>
        No fem servir galetes d’analítica ni de publicitat. Quan pagues, ets a la pàgina de
        Stripe, que té les seves pròpies normes.
      </p>
    </LegalPagina>
  );
}
