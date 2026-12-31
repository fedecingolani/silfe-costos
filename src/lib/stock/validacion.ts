// Validación pura de los formularios de stock. Repite los checks de la base
// (20261231000001_stock.sql) para dar un mensaje claro antes de ir a ella.

import { parsearImporte } from "@/lib/finanzas/ajustes";
import { esFechaValida } from "@/lib/comprobantes/validacion";
import type { TipoArticuloStock } from "@/lib/tipos";
import { esTipoArticulo } from "./articulos";

type Resultado<T> = { datos: T } | { error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Tope razonable, muy por debajo de lo que guarda numeric(14,4). */
const CANTIDAD_TOPE = 999_999_999;

export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && UUID.test(valor);
}

function limpiar(valor: unknown): string | null {
  const texto = typeof valor === "string" ? valor.trim() : "";
  return texto === "" ? null : texto;
}

/**
 * Cantidad escrita a mano (coma decimal, puntos de miles), redondeada a los
 * decimales que guarda la base. null si no es un número de cero o más.
 */
export function parsearCantidad(valor: unknown, decimales = 4): number | null {
  const n = parsearImporte(typeof valor === "string" ? valor : null);
  if (n === null || n < 0 || n > CANTIDAD_TOPE) return null;
  return Number(n.toFixed(decimales));
}

/** Para precargar un campo: coma decimal y sin puntos de miles. */
export function cantidadEditable(valor: number, decimales = 4): string {
  return String(Number(valor.toFixed(decimales))).replace(".", ",");
}

export type DatosAjusteStock = { fecha: string; cantidad: number; concepto: string; observacion: string | null };

/** Un ajuste: entrada o salida. `cantidad` sale con signo. */
export function validarAjusteStock(entrada: {
  fecha: unknown;
  sentido: unknown;
  cantidad: unknown;
  concepto: unknown;
  observacion: unknown;
}): Resultado<DatosAjusteStock> {
  const fecha = limpiar(entrada.fecha);
  if (!esFechaValida(fecha)) return { error: "La fecha no es válida." };
  if (entrada.sentido !== "entrada" && entrada.sentido !== "salida") {
    return { error: "El ajuste tiene que ser una entrada o una salida." };
  }
  const cantidad = parsearCantidad(entrada.cantidad);
  if (!cantidad) return { error: "La cantidad tiene que ser mayor que cero." };
  const concepto = limpiar(entrada.concepto);
  if (!concepto) return { error: "El concepto es obligatorio." };
  return {
    datos: {
      fecha,
      cantidad: entrada.sentido === "entrada" ? cantidad : -cantidad,
      concepto,
      observacion: limpiar(entrada.observacion),
    },
  };
}

/** El mínimo: vacío lo saca (null). */
export function validarMinimo(valor: unknown): Resultado<number | null> {
  if (limpiar(valor) === null) return { datos: null };
  const minimo = parsearCantidad(valor);
  return minimo === null ? { error: "El mínimo tiene que ser un número de cero o más." } : { datos: minimo };
}

export type RenglonStock = { tipo: TipoArticuloStock; articulo_id: string; cantidad: number };
/** Renglón como llega de la pantalla. */
export type RenglonEntrada = { tipo: string; articuloId: string; nombre: string; cantidad: string };

/** `saltarVacios`: en un conteo, lo que quedó en blanco no se contó. */
function validarRenglones(renglones: unknown, saltarVacios: boolean, decimales: number): Resultado<RenglonStock[]> {
  if (!Array.isArray(renglones)) return { error: "Los datos no son válidos. Recargá la página." };
  const datos: RenglonStock[] = [];
  const vistos = new Set<string>();
  for (const r of renglones as Partial<RenglonEntrada>[]) {
    if (!r || !esTipoArticulo(r.tipo) || !esUuid(r.articuloId)) {
      return { error: "Los datos no son válidos. Recargá la página." };
    }
    if (limpiar(r.cantidad) === null && saltarVacios) continue;
    const nombre = limpiar(r.nombre) ?? "el artículo";
    const cantidad = parsearCantidad(r.cantidad, decimales);
    if (cantidad === null) return { error: `La cantidad de ${nombre} tiene que ser un número de cero o más.` };
    const clave = `${r.tipo}:${r.articuloId}`;
    if (vistos.has(clave)) return { error: `${nombre} está repetido.` };
    vistos.add(clave);
    datos.push({ tipo: r.tipo, articulo_id: r.articuloId, cantidad });
  }
  return { datos };
}

export type EntradaConteo = { fecha: string; concepto: string; observacion: string; renglones: RenglonEntrada[] };

export function validarConteo(
  entrada: EntradaConteo,
): Resultado<{ fecha: string; concepto: string; observacion: string | null; items: RenglonStock[] }> {
  if (!esFechaValida(entrada?.fecha)) return { error: "La fecha no es válida." };
  const concepto = limpiar(entrada.concepto);
  if (!concepto) return { error: "El concepto es obligatorio." };
  const items = validarRenglones(entrada.renglones, true, 4);
  if ("error" in items) return items;
  if (items.datos.length === 0) return { error: "Cargá la cantidad contada de al menos un artículo." };
  return { datos: { fecha: entrada.fecha, concepto, observacion: limpiar(entrada.observacion), items: items.datos } };
}

export type EntradaProduccion = {
  fecha: string;
  productoId: string;
  cantidad: string;
  observacion: string;
  consumos: RenglonEntrada[];
};

export function validarProduccion(entrada: EntradaProduccion): Resultado<{
  fecha: string;
  productoId: string;
  cantidad: number;
  observacion: string | null;
  consumos: RenglonStock[];
}> {
  if (!esFechaValida(entrada?.fecha)) return { error: "La fecha no es válida." };
  if (!esUuid(entrada.productoId)) return { error: "Elegí qué se fabricó." };
  const cantidad = parsearCantidad(entrada.cantidad);
  if (!cantidad) return { error: "La cantidad fabricada tiene que ser mayor que cero." };
  const consumos = validarRenglones(entrada.consumos, false, 6);
  if ("error" in consumos) return consumos;
  if (!consumos.datos.some((c) => c.cantidad > 0)) {
    return { error: "La producción no consume nada: cargá la receta del producto o agregá lo que se usó." };
  }
  return {
    datos: {
      fecha: entrada.fecha,
      productoId: entrada.productoId,
      cantidad,
      observacion: limpiar(entrada.observacion),
      consumos: consumos.datos,
    },
  };
}
