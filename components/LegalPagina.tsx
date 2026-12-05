import type { ReactNode } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ACTUALITZAT_EL } from "@/lib/legal";

interface LegalPaginaProps {
  titol: string;
  children: ReactNode;
}

/** Marc comú de les pàgines legals: capçalera, títol, data de revisió i peu. */
export function LegalPagina({ titol, children }: LegalPaginaProps) {
  return (
    <section>
      <SiteHeader />
      <main id="contingut" className="contenidor">
        <article className="text-legal">
          <header className="pagina-cap">
            <h1>{titol}</h1>
            <p>Última actualització: {ACTUALITZAT_EL}.</p>
          </header>
          {children}
        </article>
      </main>
      <SiteFooter />
    </section>
  );
}
