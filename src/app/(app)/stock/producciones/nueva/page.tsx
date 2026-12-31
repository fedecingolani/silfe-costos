import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Migas } from "@/components/ui";
import { hoyArgentina } from "@/lib/clientes/seguimiento";
import { cargarInicio, cargarRecetas, cargarSaldos } from "../../datos";
import { FormProduccion } from "./FormProduccion";

export const dynamic = "force-dynamic";

export default async function NuevaProduccionPage() {
  const supabase = await createClient();
  const [config, saldos, recetas] = await Promise.all([
    cargarInicio(supabase),
    cargarSaldos(supabase),
    cargarRecetas(supabase),
  ]);
  const error = [config, saldos, recetas].find((v) => typeof v === "string");
  if (typeof config === "string" || typeof saldos === "string" || typeof recetas === "string") {
    return <p className="text-sm text-red-700">{error as string}</p>;
  }
  if (!config.inicio) redirect("/stock");

  return (
    <>
      <Migas items={[{ href: "/stock/producciones", texto: "Registro de producción" }, { texto: "Nueva" }]} />
      <Encabezado
        titulo="Registrar producción"
        descripcion="Elegí qué se fabricó y cuánto. El consumo sale de la receta y se puede corregir con lo que se usó de verdad."
      />
      <FormProduccion saldos={saldos} recetas={recetas} inicio={config.inicio} hoy={hoyArgentina()} />
    </>
  );
}
