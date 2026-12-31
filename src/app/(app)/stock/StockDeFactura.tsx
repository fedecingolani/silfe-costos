import { createClient } from "@/lib/supabase/server";
import { cargarInicio } from "./datos";
import { MarcaPorRemito } from "./MarcaPorRemito";

/**
 * Marca "la mercadería va por remito" en el detalle de una factura. Sólo
 * si se lleva stock y la fecha de la factura lo alcanza. Quien la usa
 * controla que la factura tenga renglones que muevan stock.
 */
export async function StockDeFactura({
  documento,
  id,
  fecha,
}: {
  documento: "compra" | "venta";
  id: string;
  fecha: string;
}) {
  const supabase = await createClient();
  const [config, excluido] = await Promise.all([
    cargarInicio(supabase),
    supabase
      .from("stock_documento_excluido")
      .select("id")
      .eq(documento === "compra" ? "comprobante_compra_id" : "comprobante_id", id)
      .maybeSingle(),
  ]);
  const error = typeof config === "string" ? config : excluido.error?.message;
  if (error || typeof config === "string") {
    return <p className="mb-4 text-sm text-red-700">No se pudo leer si la factura mueve stock: {error}</p>;
  }
  if (!config.inicio || fecha < config.inicio) return null;
  return <MarcaPorRemito documento={documento} id={id} porRemito={excluido.data !== null} />;
}
