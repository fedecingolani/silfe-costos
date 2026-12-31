/**
 * Mensajes legibles de los errores de stock (SQLSTATE ST0xx, ver
 * 20261231000001_stock.sql). Las acciones los devuelven en lugar de
 * lanzarlos: en producción Next reemplaza el mensaje de un error lanzado.
 */
export type ErrorBase = { code?: string; message: string };

const PROPIOS: Record<string, string> = {
  ST001: "Ya hay ajustes o producciones: la fecha de inicio no se puede cambiar.",
  ST002: "Todavía no se empezó a llevar stock: elegí la fecha de inicio en Stock.",
  ST004: "La fecha no puede ser futura.",
  ST005: "El registro ya no se puede modificar. Recargá la página.",
  ST006: "Los ajustes y las producciones no se borran: se anulan con un motivo.",
  ST007: "Escribí el motivo de la anulación.",
  ST009: "La producción no consume nada: cargá la receta del producto o agregá lo que se usó.",
  ST010: "Revisá el consumo: cada materia prima o subgrupo va una sola vez, y un producto no se consume a sí mismo.",
  ST011: "Revisá el conteo: cada artículo va una sola vez, con una cantidad de cero o más.",
  "23503": "El artículo ya no existe. Recargá la página.",
  "22003": "La cantidad es demasiado grande.",
};

/** Los que nombran una fecha o un producto se muestran con el mensaje de la base. */
const DE_LA_BASE = new Set(["ST003", "ST012"]);

export function mensajeErrorStock(error: ErrorBase, contexto: string): string {
  const code = error.code ?? "";
  if (DE_LA_BASE.has(code)) return error.message;
  return PROPIOS[code] ?? `No se pudo ${contexto}: ${error.message}`;
}
