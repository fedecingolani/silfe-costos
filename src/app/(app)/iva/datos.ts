import {
  filaCompra,
  filaVenta,
  rangoFechas,
  traerTodo,
  type CompraIva,
  type FilaIva,
  type Periodo,
  type VentaIva,
} from "@/lib/iva/iva";
import { createClient } from "@/lib/supabase/server";

export type DatosIva = { ventas: FilaIva[]; compras: FilaIva[]; error: string | null };

/**
 * Comprobantes del período que cuentan para el IVA:
 * - ventas: autorizados A y B, sin los de homologación (no tienen validez
 *   fiscal) ni los X (no llevan IVA);
 * - compras: confirmados (ni borradores ni anulados). Los B y C se listan,
 *   con IVA 0 porque no lo discriminan.
 */
export async function cargarIva(periodo: Periodo): Promise<DatosIva> {
  const supabase = await createClient();
  const { desde, hasta } = rangoFechas(periodo);
  const [ventas, compras] = await Promise.all([
    traerTodo<VentaIva>((inicio, fin) =>
      supabase
        .from("comprobante")
        .select(
          "id, fecha, clase, letra, punto_venta, numero, neto, no_gravado, iva, total, receptor_razon_social, receptor_doc_nro, cliente(razon_social)",
        )
        .eq("estado", "autorizado")
        .in("letra", ["A", "B"])
        .or("ambiente.is.null,ambiente.eq.produccion")
        .gte("fecha", desde)
        .lte("fecha", hasta)
        .order("fecha")
        .order("id")
        .range(inicio, fin)
        .overrideTypes<VentaIva[], { merge: false }>(),
    ),
    traerTodo<CompraIva>((inicio, fin) =>
      supabase
        .from("comprobante_compra")
        .select(
          "id, fecha, tipo, letra, punto_venta, numero, neto_gravado, no_gravado, exento, iva, percepcion_iva, total, proveedor(nombre, cuit)",
        )
        .eq("estado", "confirmado")
        .gte("fecha", desde)
        .lte("fecha", hasta)
        .order("fecha")
        .order("id")
        .range(inicio, fin)
        .overrideTypes<CompraIva[], { merge: false }>(),
    ),
  ]);
  return {
    ventas: ventas.filas.map(filaVenta),
    compras: compras.filas.map(filaCompra),
    error: ventas.error ?? compras.error,
  };
}
