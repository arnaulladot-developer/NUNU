import { BuidaCistella } from "@/components/BuidaCistella";
import { NavLink } from "@/components/NavLink";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { FORMAT_ID_COMANDA } from "@/lib/comanda/id";
import { CONTACTE } from "@/lib/data";
import { metadataPrivada } from "@/lib/seo";

export const metadata = metadataPrivada("Comanda rebuda", "/comanda/confirmada");

interface PageProps {
  searchParams: Promise<{ comanda?: string | string[] }>;
}

/**
 * Pàgina a la qual Stripe torna el client després de pagar. No consulta la
 * base de dades ni confirma res: només mostra el número de comanda que ha
 * rebut a l'adreça. Qui marca la comanda com a pagada és el webhook, i
 * qualsevol que hi posi un número inventat no n'obté cap dada.
 */
export default async function Page({ searchParams }: PageProps) {
  const { comanda } = await searchParams;
  const numero = typeof comanda === "string" && FORMAT_ID_COMANDA.test(comanda) ? comanda : null;

  return (
    <section>
      <SiteHeader />
      <div className="contenidor">
        {numero ? (
          <>
            <BuidaCistella />
            <div className="pagina-cap">
              <h1>Gràcies per la teva comanda</h1>
              <p>La Núria la prepara a mà i l&apos;envia en 2-3 dies laborables.</p>
            </div>
            <div className="seguiment-detall">
              <p>
                <strong>Número de comanda: {numero}</strong>
              </p>
              <p>Guarda aquest número: el necessitaràs per seguir la comanda.</p>
              <p>
                Si tens qualsevol dubte, escriu-nos per WhatsApp al{" "}
                <a href={CONTACTE.whatsappHref}>{CONTACTE.telefon}</a>.
              </p>
            </div>
          </>
        ) : (
          <div className="pagina-cap">
            <h1>No trobem el número de comanda</h1>
            <p>
              Si acabes de pagar, escriu-nos per WhatsApp al{" "}
              <a href={CONTACTE.whatsappHref}>{CONTACTE.telefon}</a> i ho mirem.
            </p>
          </div>
        )}
        <p>
          <NavLink to="inici" className="enllac-fletxa">
            Tornar a l&apos;inici
          </NavLink>
        </p>
      </div>
      <SiteFooter />
    </section>
  );
}
