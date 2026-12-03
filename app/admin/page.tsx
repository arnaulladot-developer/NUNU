import { redirect } from "next/navigation";
import { Admin } from "@/components/screens/Admin";
import { sessioActual } from "@/lib/auth/sessio";
import { llistaComandesPagades } from "@/lib/comanda/admin";
import { llegeixExhaurits } from "@/lib/comanda/repositori";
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
  const [comandes, exhaurits] = await Promise.all([
    llistaComandesPagades(db),
    llegeixExhaurits(db),
  ]);
  return <Admin comandes={comandes} exhaurits={[...exhaurits]} />;
}
