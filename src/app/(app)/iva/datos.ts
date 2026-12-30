import {
  filaCompra,
  filaRetencion,
  filaVenta,
  rangoFechas,
  traerTodo,
  type CompraIva,
  type FilaIva,
  type FilaRetencion,
  type Periodo,
  type RetencionIva,
  type VentaIva,
} from "@/lib/iva/iva";
import { createClient } from "@/lib/supabase/server";

export type DatosIva = {
  ventas: FilaIva[];
  compras: FilaIva[];
  retenciones: FilaRetencion[];
  error: string | null;
};

/**
 * Comprobantes del período que cuentan para el IVA:
 * - ventas: autorizados A y B, sin los de homologación (no tienen validez
 *   fiscal) ni los X (no llevan IVA);
 * - compras: confirmados (ni borradores ni anulados). Los B y C se listan,
 *   con IVA 0 porque no lo discriminan;
 * - retenciones: las de IVA de recibos emitidos, por la fecha de la retención.
 */
export async function cargarIva(periodo: Periodo): Promise<DatosIva> {
  const supabase = await createClient();
  const { desde, hasta } = rangoFechas(periodo);
  const [ventas, compras, retenciones] = await Promise.all([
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
    traerTodo<RetencionIva>((inicio, fin) =>
      supabase
        .from("recibo_medio")
        .select(
          "id, importe, certificado, fecha_retencion, recibo!inner(id, numero_texto, cliente(razon_social, cuit))",
        )
        .eq("tipo", "retencion")
        .eq("retencion_tipo", "iva")
        .eq("recibo.estado", "emitido")
        .gte("fecha_retencion", desde)
        .lte("fecha_retencion", hasta)
        .order("fecha_retencion")
        .order("id")
        .range(inicio, fin)
        .overrideTypes<RetencionIva[], { merge: false }>(),
    ),
  ]);
  return {
    ventas: ventas.filas.map(filaVenta),
    compras: compras.filas.map(filaCompra),
    retenciones: retenciones.filas.map(filaRetencion),
    error: ventas.error ?? compras.error ?? retenciones.error,
  };
}
