import type { SaldoStock, TipoArticuloStock } from "@/lib/tipos";

/** Segmento de la URL de cada tipo de artículo: /stock/<segmento>/<id>. */
const SEGMENTOS: Record<TipoArticuloStock, string> = {
  materia_prima: "materia-prima",
  producto: "producto",
};

export function esTipoArticulo(valor: unknown): valor is TipoArticuloStock {
  return valor === "materia_prima" || valor === "producto";
}

export function tipoDeSegmento(segmento: string): TipoArticuloStock | null {
  return (Object.keys(SEGMENTOS) as TipoArticuloStock[]).find((t) => SEGMENTOS[t] === segmento) ?? null;
}

export function rutaArticulo(tipo: TipoArticuloStock, id: string): string {
  return `/stock/${SEGMENTOS[tipo]}/${id}`;
}

export const GRUPOS_STOCK = ["materias", "terminados", "subgrupos"] as const;
export type GrupoStock = (typeof GRUPOS_STOCK)[number];

export const NOMBRES_GRUPO_STOCK: Record<GrupoStock, string> = {
  materias: "Materias primas",
  terminados: "Productos terminados",
  subgrupos: "Subgrupos",
};

export function grupoDe(saldo: Pick<SaldoStock, "tipo" | "tipo_producto">): GrupoStock {
  if (saldo.tipo === "materia_prima") return "materias";
  return saldo.tipo_producto === "SUBGRUPO" ? "subgrupos" : "terminados";
}

export type FiltrosStock = { q: string; grupo: GrupoStock | null; soloAvisos: boolean };

export function leerFiltros(parametros: { q?: string; grupo?: string; avisos?: string }): FiltrosStock {
  return {
    q: (parametros.q ?? "").trim(),
    grupo: GRUPOS_STOCK.find((g) => g === parametros.grupo) ?? null,
    soloAvisos: parametros.avisos === "1",
  };
}

/** Necesita atención: negativo o por debajo del mínimo. */
export function tieneAviso(saldo: Pick<SaldoStock, "stock" | "bajo_minimo">): boolean {
  return saldo.stock < 0 || saldo.bajo_minimo;
}

/**
 * Los artículos de la lista. Un inactivo sólo aparece si le queda stock:
 * hay mercadería que alguien tiene que resolver.
 */
export function filtrarSaldos(saldos: readonly SaldoStock[], filtros: FiltrosStock): SaldoStock[] {
  const q = filtros.q.toLowerCase();
  return saldos.filter(
    (s) =>
      (s.activo || s.stock !== 0) &&
      (!filtros.grupo || grupoDe(s) === filtros.grupo) &&
      (!filtros.soloAvisos || tieneAviso(s)) &&
      (!q || [s.codigo, s.nombre, s.categoria ?? ""].some((v) => v.toLowerCase().includes(q))),
  );
}

/** Lo mismo en la unidad de compra, o null si es la misma unidad o no es una materia prima. */
export function enUnidadDeCompra(
  saldo: Pick<SaldoStock, "stock" | "unidad" | "unidad_compra" | "factor_conversion">,
): { cantidad: number; unidad: string } | null {
  if (!saldo.unidad_compra || !saldo.factor_conversion || saldo.unidad_compra === saldo.unidad) return null;
  return { cantidad: saldo.stock / saldo.factor_conversion, unidad: saldo.unidad_compra };
}
