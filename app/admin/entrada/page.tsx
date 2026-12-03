import { redirect } from "next/navigation";
import { FormulariEntrada } from "@/components/screens/FormulariEntrada";
import { sessioActual } from "@/lib/auth/sessio";
import { metadataPrivada } from "@/lib/seo";

export const metadata = metadataPrivada("Entrada al panell", "/admin/entrada");

export default async function Page() {
  if (await sessioActual()) redirect("/admin");
  return <FormulariEntrada />;
}
