import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { traerTodo } from "@/lib/iva/iva";
import type { MovimientoStock, Produccion, RecetaConsumo, SaldoStock, TipoArticuloStock } from "@/lib/tipos";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const LIMITE_MOVIMIENTOS = 500;
export const LIMITE_PRODUCCIONES = 200;

/** Fecha desde la que se lleva stock; null si todavía no se empezó. */
export async function cargarInicio(supabase: Supabase): Promise<{ inicio: string | null } | string> {
  const { data, error } = await supabase.from("stock_configuracion").select("fecha_inicio").eq("id", true).maybeSingle();
  if (error) return `No se pudo leer la configuración de stock: ${error.message}`;
  return { inicio: (data?.fecha_inicio as string | undefined) ?? null };
}

function aSaldo(fila: SaldoStock): SaldoStock {
  return {
    ...fila,
    stock: Number(fila.stock),
    stock_minimo: fila.stock_minimo === null ? null : Number(fila.stock_minimo),
    factor_conversion: fila.factor_conversion === null ? null : Number(fila.factor_conversion),
  };
}

export async function cargarSaldos(supabase: Supabase): Promise<SaldoStock[] | string> {
  const { filas, error } = await traerTodo<SaldoStock>((inicio, fin) =>
    supabase.from("v_stock_saldo").select("*").order("tipo").order("codigo").order("articulo_id").range(inicio, fin),
  );
  if (error) return `No se pudo leer el stock: ${error}`;
  return filas.map(aSaldo);
}

export async function cargarSaldo(
  supabase: Supabase,
  tipo: TipoArticuloStock,
  id: string,
): Promise<SaldoStock | null | string> {
  const { data, error } = await supabase
    .from("v_stock_saldo")
    .select("*")
    .eq("tipo", tipo)
    .eq("articulo_id", id)
    .maybeSingle();
  if (error) return `No se pudo leer el stock: ${error.message}`;
  return data ? aSaldo(data as SaldoStock) : null;
}

/** Movimientos del rango, del más nuevo al más viejo, con el saldo acumulado desde el inicio. */
export async function cargarMovimientosStock(
  supabase: Supabase,
  tipo: TipoArticuloStock,
  id: string,
  desde: string,
  hasta: string | null,
): Promise<MovimientoStock[] | string> {
  let consulta = supabase.from("v_movimiento_stock").select("*").eq("tipo", tipo).eq("articulo_id", id).gte("fecha", desde);
  if (hasta) consulta = consulta.lte("fecha", hasta);
  const { data, error } = await consulta
    .order("fecha", { ascending: false })
    .order("creado_en", { ascending: false })
    .order("origen_id", { ascending: false })
    .order("origen", { ascending: false })
    .limit(LIMITE_MOVIMIENTOS);
  if (error) return `No se pudieron leer los movimientos: ${error.message}`;
  return ((data ?? []) as MovimientoStock[]).map((m) => ({
    ...m,
    cantidad: Number(m.cantidad),
    entrada: Number(m.entrada),
    salida: Number(m.salida),
    saldo: Number(m.saldo),
  }));
}

export type AjusteAnulado = {
  id: string;
  fecha: string;
  concepto: string;
  cantidad: number;
  motivo_anulacion: string | null;
};

/** Los ajustes anulados del rango: no son movimientos, pero su motivo queda a la vista. */
export async function cargarAjustesAnulados(
  supabase: Supabase,
  tipo: TipoArticuloStock,
  id: string,
  desde: string,
  hasta: string | null,
): Promise<AjusteAnulado[] | string> {
  let consulta = supabase
    .from("ajuste_stock")
    .select("id, fecha, concepto, cantidad, motivo_anulacion")
    .eq(tipo === "materia_prima" ? "materia_prima_id" : "producto_id", id)
    .eq("estado", "anulado")
    .gte("fecha", desde);
  if (hasta) consulta = consulta.lte("fecha", hasta);
  const { data, error } = await consulta
    .order("fecha", { ascending: false })
    .order("creado_en", { ascending: false })
    .limit(LIMITE_MOVIMIENTOS);
  if (error) return `No se pudieron leer los ajustes anulados: ${error.message}`;
  return ((data ?? []) as AjusteAnulado[]).map((a) => ({ ...a, cantidad: Number(a.cantidad) }));
}

export async function cargarRecetas(supabase: Supabase): Promise<RecetaConsumo[] | string> {
  const { filas, error } = await traerTodo<RecetaConsumo>((inicio, fin) =>
    supabase
      .from("v_receta_consumo")
      .select("*")
      .order("producto_id")
      .order("orden")
      .order("tipo")
      .order("articulo_id")
      .range(inicio, fin),
  );
  if (error) return `No se pudieron leer las recetas: ${error}`;
  return filas.map((r) => ({ ...r, cantidad: Number(r.cantidad) }));
}

export type ProduccionConProducto = Produccion & { producto: { codigo: string; nombre: string; unidad: { codigo: string } | null } };

const COLUMNAS_PRODUCCION =
  "id, numero, fecha, producto_id, cantidad, observacion, estado, anulado_en, motivo_anulacion, creado_en, " +
  "producto(codigo, nombre, unidad:unidad_medida!unidad_id(codigo))";

export async function cargarProducciones(supabase: Supabase): Promise<ProduccionConProducto[] | string> {
  const { data, error } = await supabase
    .from("produccion")
    .select(COLUMNAS_PRODUCCION)
    .order("fecha", { ascending: false })
    .order("numero", { ascending: false })
    .limit(LIMITE_PRODUCCIONES);
  if (error) return `No se pudieron leer las producciones: ${error.message}`;
  return (data ?? []) as unknown as ProduccionConProducto[];
}

export type ConsumoLeido = {
  id: string;
  cantidad: number;
  cantidad_receta: number | null;
  materia_prima: { id: string; codigo: string; nombre: string; unidad: { codigo: string } | null } | null;
  producto: { id: string; codigo: string; nombre: string; unidad: { codigo: string } | null } | null;
};

export async function cargarProduccion(
  supabase: Supabase,
  id: string,
): Promise<{ produccion: ProduccionConProducto; consumos: ConsumoLeido[] } | null | string> {
  const [produccion, consumos] = await Promise.all([
    supabase.from("produccion").select(COLUMNAS_PRODUCCION).eq("id", id).maybeSingle(),
    supabase
      .from("produccion_consumo")
      .select(
        "id, cantidad, cantidad_receta, materia_prima(id, codigo, nombre, unidad:unidad_medida!unidad_uso_id(codigo)), " +
          "producto(id, codigo, nombre, unidad:unidad_medida!unidad_id(codigo))",
      )
      .eq("produccion_id", id)
      .order("orden"),
  ]);
  const error = produccion.error ?? consumos.error;
  if (error) return `No se pudo leer la producción: ${error.message}`;
  if (!produccion.data) return null;
  return {
    produccion: produccion.data as unknown as ProduccionConProducto,
    consumos: (consumos.data ?? []) as unknown as ConsumoLeido[],
  };
}
