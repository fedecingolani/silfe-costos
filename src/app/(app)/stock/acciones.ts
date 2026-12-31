"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validarMotivoAnulacion } from "@/lib/cobranzas/anulacion";
import { esFechaValida } from "@/lib/comprobantes/validacion";
import { esTipoArticulo } from "@/lib/stock/articulos";
import { mensajeErrorStock } from "@/lib/stock/errores";
import {
  esUuid,
  validarAjusteStock,
  validarConteo,
  validarMinimo,
  validarProduccion,
  type EntradaConteo,
  type EntradaProduccion,
} from "@/lib/stock/validacion";
import type { TipoArticuloStock } from "@/lib/tipos";

// Next enmascara en producción los errores lanzados desde una acción: las
// acciones devuelven el mensaje en lugar de lanzarlo.

export type ResultadoStock = { error?: string };

/** Cualquier movimiento cambia saldos y detalles: se refresca todo /stock. */
function refrescar() {
  revalidatePath("/stock", "layout");
}

export async function guardarInicio(formData: FormData): Promise<ResultadoStock> {
  const fecha = String(formData.get("fecha") ?? "");
  if (!esFechaValida(fecha)) return { error: "La fecha no es válida." };
  const supabase = await createClient();
  const { error } = await supabase.from("stock_configuracion").upsert({ id: true, fecha_inicio: fecha });
  if (error) return { error: mensajeErrorStock(error, "guardar la fecha de inicio") };
  refrescar();
  return {};
}

export async function registrarAjusteStock(
  tipo: TipoArticuloStock,
  articuloId: string,
  formData: FormData,
): Promise<ResultadoStock> {
  if (!esTipoArticulo(tipo) || !esUuid(articuloId)) return { error: "Artículo inválido." };
  const entrada = validarAjusteStock({
    fecha: formData.get("fecha"),
    sentido: formData.get("sentido"),
    cantidad: formData.get("cantidad"),
    concepto: formData.get("concepto"),
    observacion: formData.get("observacion"),
  });
  if ("error" in entrada) return { error: entrada.error };
  const supabase = await createClient();
  const { error } = await supabase
    .from("ajuste_stock")
    .insert({ ...entrada.datos, [tipo === "materia_prima" ? "materia_prima_id" : "producto_id"]: articuloId });
  if (error) return { error: mensajeErrorStock(error, "registrar el ajuste") };
  refrescar();
  return {};
}

export async function guardarMinimo(
  tipo: TipoArticuloStock,
  articuloId: string,
  formData: FormData,
): Promise<ResultadoStock> {
  if (!esTipoArticulo(tipo) || !esUuid(articuloId)) return { error: "Artículo inválido." };
  const minimo = validarMinimo(formData.get("minimo"));
  if ("error" in minimo) return { error: minimo.error };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(tipo)
    .update({ stock_minimo: minimo.datos })
    .eq("id", articuloId)
    .select("id");
  if (error) return { error: mensajeErrorStock(error, "guardar el mínimo") };
  if (!data?.length) return { error: "El artículo ya no existe. Recargá la página." };
  refrescar();
  return {};
}

/** Registra un conteo. `ajustados`: cuántos artículos no coincidían. */
export async function registrarConteo(entrada: EntradaConteo): Promise<ResultadoStock & { ajustados?: number }> {
  const conteo = validarConteo(entrada);
  if ("error" in conteo) return { error: conteo.error };
  const { fecha, concepto, observacion, items } = conteo.datos;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("registrar_conteo_stock", {
    p_fecha: fecha,
    p_concepto: concepto,
    p_observacion: observacion,
    p_items: items,
  });
  if (error) return { error: mensajeErrorStock(error, "registrar el conteo") };
  refrescar();
  return { ajustados: Number(data) };
}

export async function registrarProduccion(entrada: EntradaProduccion): Promise<ResultadoStock & { id?: string }> {
  const produccion = validarProduccion(entrada);
  if ("error" in produccion) return { error: produccion.error };
  const { fecha, productoId, cantidad, observacion, consumos } = produccion.datos;
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("registrar_produccion", {
      p_fecha: fecha,
      p_producto_id: productoId,
      p_cantidad: cantidad,
      p_observacion: observacion,
      p_consumos: consumos,
    })
    .single();
  if (error) return { error: mensajeErrorStock(error, "registrar la producción") };
  refrescar();
  return { id: (data as { id: string }).id };
}

/** Anula un ajuste o una producción vigente; el trigger pone la fecha de anulación. */
export async function anularRegistro(
  registro: "ajuste" | "produccion",
  id: string,
  motivo: string,
): Promise<ResultadoStock> {
  if ((registro !== "ajuste" && registro !== "produccion") || !esUuid(id)) return { error: "Registro inválido." };
  const errorMotivo = validarMotivoAnulacion(motivo);
  if (errorMotivo) return { error: errorMotivo };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(registro === "ajuste" ? "ajuste_stock" : "produccion")
    .update({ estado: "anulado", motivo_anulacion: motivo.trim() })
    .eq("id", id)
    .eq("estado", "vigente")
    .select("id");
  if (error) return { error: mensajeErrorStock(error, "anular") };
  if (!data?.length) return { error: "Ya estaba anulado o no existe. Recargá la página." };
  refrescar();
  return {};
}

/** Marca (o desmarca) una factura cuya mercadería entra o sale por un remito sin vincular. */
export async function marcarPorRemito(
  documento: "compra" | "venta",
  id: string,
  porRemito: boolean,
): Promise<ResultadoStock> {
  if ((documento !== "compra" && documento !== "venta") || !esUuid(id)) return { error: "Factura inválida." };
  const columna = documento === "compra" ? "comprobante_compra_id" : "comprobante_id";
  const fila = {
    comprobante_compra_id: documento === "compra" ? id : null,
    comprobante_id: documento === "venta" ? id : null,
  };
  const supabase = await createClient();
  const { error } = porRemito
    ? await supabase.from("stock_documento_excluido").upsert(fila, { onConflict: columna, ignoreDuplicates: true })
    : await supabase.from("stock_documento_excluido").delete().eq(columna, id);
  if (error) return { error: mensajeErrorStock(error, "guardar el cambio") };
  refrescar();
  revalidatePath(documento === "compra" ? `/compras/comprobantes/${id}` : `/comprobantes/${id}`);
  return {};
}
