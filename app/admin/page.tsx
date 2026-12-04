import { redirect } from "next/navigation";
import { Admin } from "@/components/screens/Admin";
import { sessioActual } from "@/lib/auth/sessio";
import { llistaComandesPagades } from "@/lib/comanda/admin";
import { llegeixExhaurits } from "@/lib/comanda/repositori";
import { llistaSollicituds, netejaSollicitudsAntigues } from "@/lib/contacte/repositori";
import { baseDeDades } from "@/lib/db";
import { metadataPrivada } from "@/lib/seo";

export const metadata = metadataPrivada("Panell intern", "/admin");

/**
 * Panell de la propietària. Sense sessió oberta redirigeix a l'entrada i no
 * arriba a llegir res de la base de dades. La pàgina és dinàmica (llegeix les
 * capçaleres de la petició), així que mai no es serveix des de cap memòria cau.
 */
export default async function Page() {
  if (!(await sessioActual())) redirect("/admin/entrada");

  const db = baseDeDades();
  // De manteniment: si falla, el panell s'ha de poder obrir igualment.
  await netejaSollicitudsAntigues(db).catch((error: unknown) => {
    console.error(
      "Panell: no s'han pogut esborrar les sol·licituds antigues.",
      error instanceof Error ? error.message : String(error),
    );
  });
  const [comandes, exhaurits, sollicituds] = await Promise.all([
    llistaComandesPagades(db),
    llegeixExhaurits(db),
    llistaSollicituds(db),
  ]);
  return <Admin comandes={comandes} exhaurits={[...exhaurits]} sollicituds={sollicituds} />;
}
