import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Migas } from "@/components/ui";
import { hoyArgentina } from "@/lib/clientes/seguimiento";
import { filtrarSaldos, leerFiltros } from "@/lib/stock/articulos";
import { cargarInicio, cargarSaldos } from "../datos";
import { FormConteo } from "./FormConteo";

export const dynamic = "force-dynamic";

export default async function ConteoPage() {
  const supabase = await createClient();
  const [config, saldos] = await Promise.all([cargarInicio(supabase), cargarSaldos(supabase)]);
  if (typeof config === "string") return <p className="text-sm text-red-700">{config}</p>;
  if (typeof saldos === "string") return <p className="text-sm text-red-700">{saldos}</p>;
  if (!config.inicio) redirect("/stock");

  return (
    <>
      <Migas items={[{ href: "/stock", texto: "Stock" }, { texto: "Conteo" }]} />
      <Encabezado
        titulo="Cargar conteo"
        descripcion="Escribí lo que contaste. Se registra un ajuste por cada diferencia; lo que dejes vacío no cambia."
      />
      <FormConteo articulos={filtrarSaldos(saldos, leerFiltros({}))} inicio={config.inicio} hoy={hoyArgentina()} />
    </>
  );
}
