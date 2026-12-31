import type { MovimientoStock, OrigenMovimientoStock } from "@/lib/tipos";

const NOMBRES: Record<OrigenMovimientoStock, string> = {
  remito_compra: "Remito de compra",
  factura_compra: "Factura de compra",
  produccion: "Producción",
  consumo: "Consumo",
  remito_venta: "Remito de venta",
  factura_venta: "Factura de venta",
  ajuste: "Ajuste",
};

const RUTAS: Record<Exclude<OrigenMovimientoStock, "ajuste">, string> = {
  remito_compra: "/compras/remitos",
  factura_compra: "/compras/comprobantes",
  produccion: "/stock/producciones",
  consumo: "/stock/producciones",
  remito_venta: "/remitos",
  factura_venta: "/comprobantes",
};

export function nombreOrigenStock(origen: OrigenMovimientoStock): string {
  return NOMBRES[origen] ?? origen;
}

/** Página del documento, o null en un ajuste (se ve en la misma tabla). */
export function enlaceOrigenStock(movimiento: Pick<MovimientoStock, "origen" | "origen_id">): string | null {
  return movimiento.origen === "ajuste" ? null : `${RUTAS[movimiento.origen]}/${movimiento.origen_id}`;
}
