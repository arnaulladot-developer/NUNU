"use client";

import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { NavLink } from "@/components/NavLink";
import { ProductCard } from "@/components/ProductCard";
import { PRODUCTES, getCategoria, type CategoriaId } from "@/lib/data";

interface BotigaProps {
  /** Sense categoria, la pàgina és "Flors" i mostra les flors. */
  categoriaId?: CategoriaId;
}

export function Botiga({ categoriaId }: BotigaProps) {
  const categoria = getCategoria(categoriaId ?? null);
  // Sense filtre, la pàgina "Flors" mostra les flors; Nadal té el seu menú.
  const productes = PRODUCTES.filter((producte) =>
    categoria
      ? producte.categoria === categoria.id
      : getCategoria(producte.categoria)?.seccio === "flors",
  );

  return (
    <section>
      <SiteHeader />
      <main id="contingut" className="contenidor">
        <div className="pagina-cap">
          <h1>{categoria ? categoria.nom : "Flors"}</h1>
          <p>Enviament gratuït a partir de 45 €; per sota, 4,90 €.</p>
        </div>

        {productes.length === 0 ? (
          <div className="estat-buit">
            <h2>Encara no tenim {categoria?.buit} a la botiga</h2>
            <p>
              Estem preparant aquesta secció. Si en vols un per a una data
              concreta, escriu-nos i ho mirem.
            </p>
            <NavLink to="contacte" className="boto boto-principal">
              Escriure a la Núria
            </NavLink>
          </div>
        ) : (
          <div className="productes-graella">
            {productes.map((producte) => (
              <ProductCard key={producte.id} producte={producte} />
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </section>
  );
}
