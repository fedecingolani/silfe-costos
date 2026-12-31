// Validación pura de los formularios de stock. Repite los checks de la base
// (20261231000001_stock.sql) para dar un mensaje claro antes de ir a ella.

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

/** "1.500": en un importe son mil quinientos, pero en una receta es uno y medio. */
const AMBIGUA = /^[1-9]\d{0,2}\.\d{3}$/;
/** Con coma decimal y, si hay, puntos de miles bien puestos. */
const CON_COMA = /^(\d+|\d{1,3}(\.\d{3})+),\d+$/;
const CON_MILES = /^[1-9]\d{0,2}(\.\d{3}){2,}$/;
const CON_PUNTO = /^\d+(\.\d+)?$/;

/**
 * Cantidad escrita a mano, redondeada a los decimales que guarda la base:
 * "1.500,25", "1500,25", "1500.25" y "0.125". null si no es un número de
 * cero o más, o si el punto puede ser tanto decimal como de miles
 * ("1.500"): leerlo mal multiplicaría el stock por mil.
 */
export function parsearCantidad(valor: unknown, decimales = 4): number | null {
  let texto = limpiar(valor);
  if (texto === null || AMBIGUA.test(texto)) return null;
  if (CON_COMA.test(texto) || CON_MILES.test(texto)) texto = texto.replace(/\./g, "").replace(",", ".");
  if (!CON_PUNTO.test(texto)) return null;
  const n = Number(texto);
  return n > CANTIDAD_TOPE ? null : Number(n.toFixed(decimales));
}

/** Por qué no se pudo leer la cantidad: `general`, salvo que sea ambigua. */
function errorCantidad(valor: unknown, general: string): string {
  const texto = limpiar(valor);
  if (texto === null || !AMBIGUA.test(texto)) return general;
  return `«${texto}» es ambiguo: escribí ${texto.replace(".", "")} o ${cantidadEditable(Number(texto))}.`;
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
  if (!cantidad) return { error: errorCantidad(entrada.cantidad, "La cantidad tiene que ser mayor que cero.") };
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
  if (minimo === null) return { error: errorCantidad(valor, "El mínimo tiene que ser un número de cero o más.") };
  return { datos: minimo };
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
    if (cantidad === null) {
      const general = `La cantidad de ${nombre} tiene que ser un número de cero o más.`;
      const error = errorCantidad(r.cantidad, general);
      return { error: error === general ? general : `${nombre}: ${error}` };
    }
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
  if (!cantidad) return { error: errorCantidad(entrada.cantidad, "La cantidad fabricada tiene que ser mayor que cero.") };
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
