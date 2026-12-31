import { describe, expect, it } from "vitest";
import type { SaldoStock } from "@/lib/tipos";
import { enUnidadDeCompra, filtrarSaldos, leerFiltros, rutaArticulo, tipoDeSegmento } from "./articulos";
import { mensajeErrorStock } from "./errores";
import { enlaceOrigenStock } from "./movimientos";
import { cantidadEditable, parsearCantidad, validarAjusteStock, validarConteo, validarMinimo, validarProduccion } from "./validacion";

const ID = "00000000-0000-4000-8000-000000000001";
const OTRO = "00000000-0000-4000-8000-000000000002";

const soga: SaldoStock = {
  tipo: "materia_prima",
  articulo_id: ID,
  codigo: "MP-001",
  nombre: "Soga",
  categoria: "Cordelería",
  tipo_producto: null,
  unidad: "m",
  unidad_compra: "kg",
  factor_conversion: 20,
  stock_minimo: null,
  activo: true,
  stock: 100,
  ultimo_movimiento: null,
  bajo_minimo: false,
};
const correa: SaldoStock = {
  ...soga,
  tipo: "producto",
  tipo_producto: "SUBGRUPO",
  codigo: "SG-001",
  nombre: "Correa",
  categoria: null,
  unidad: "u",
  unidad_compra: null,
  factor_conversion: null,
  stock: -2,
};

describe("cantidades", () => {
  it("acepta coma decimal y puntos de miles", () => {
    expect(parsearCantidad("1.500,25")).toBe(1500.25);
    expect(parsearCantidad("0")).toBe(0);
  });
  it("rechaza negativos, texto y vacío", () => {
    for (const v of ["-1", "abc", "", null]) expect(parsearCantidad(v)).toBeNull();
  });
  it("un punto suelto es decimal, salvo que pueda ser de miles", () => {
    expect(parsearCantidad("0.125")).toBe(0.125);
    expect(parsearCantidad("1500.5")).toBe(1500.5);
    expect(parsearCantidad("1.500.000")).toBe(1500000);
    for (const v of ["1.500", "12.345", "1,500.25", "1.50,2"]) expect(parsearCantidad(v)).toBeNull();
  });
  it("explica la cantidad ambigua en cada formulario", () => {
    const error = expect.stringContaining("«1.500» es ambiguo");
    expect(validarMinimo("1.500")).toEqual({ error });
    const base = { fecha: "2026-12-31", concepto: "Conteo", observacion: "" };
    expect(validarAjusteStock({ ...base, sentido: "entrada", cantidad: "1.500" })).toEqual({ error });
    const renglon = { tipo: "materia_prima", articuloId: ID, nombre: "Soga", cantidad: "1.500" };
    expect(validarConteo({ ...base, renglones: [renglon] })).toEqual({ error });
    expect(
      validarProduccion({ ...base, productoId: OTRO, cantidad: "1.500", consumos: [{ ...renglon, cantidad: "1" }] }),
    ).toEqual({ error });
  });
  it("lo precargado se vuelve a leer igual", () => {
    expect(cantidadEditable(1234.5)).toBe("1234,5");
    expect(parsearCantidad(cantidadEditable(1.125))).toBe(1.125);
    expect(parsearCantidad(cantidadEditable(18.935387), 6)).toBe(18.9354);
  });
});

describe("artículos", () => {
  it("la ruta vuelve al mismo tipo", () => {
    expect(rutaArticulo("materia_prima", ID)).toBe(`/stock/materia-prima/${ID}`);
    expect(tipoDeSegmento("materia-prima")).toBe("materia_prima");
    expect(tipoDeSegmento("otro")).toBeNull();
  });
  it("filtra por grupo, texto y avisos", () => {
    const filtrar = (p: Parameters<typeof leerFiltros>[0]) => filtrarSaldos([soga, correa], leerFiltros(p)).map((s) => s.codigo);
    expect(filtrar({})).toEqual(["MP-001", "SG-001"]);
    expect(filtrar({ grupo: "subgrupos" })).toEqual(["SG-001"]);
    expect(filtrar({ q: "cordel" })).toEqual(["MP-001"]);
    expect(filtrar({ avisos: "1" })).toEqual(["SG-001"]);
  });
  it("un inactivo aparece sólo si le queda stock", () => {
    const filtros = leerFiltros({});
    expect(filtrarSaldos([{ ...soga, activo: false, stock: 0 }], filtros)).toHaveLength(0);
    expect(filtrarSaldos([{ ...soga, activo: false }], filtros)).toHaveLength(1);
  });
  it("muestra el equivalente en unidad de compra sólo si es otra", () => {
    expect(enUnidadDeCompra(soga)).toEqual({ cantidad: 5, unidad: "kg" });
    expect(enUnidadDeCompra({ ...soga, unidad_compra: "m" })).toBeNull();
    expect(enUnidadDeCompra(correa)).toBeNull();
  });
});

describe("ajuste", () => {
  const base = { fecha: "2026-12-31", sentido: "salida", cantidad: "3,5", concepto: " Rotura ", observacion: "" };
  it("una salida queda negativa", () => {
    expect(validarAjusteStock(base)).toEqual({
      datos: { fecha: "2026-12-31", cantidad: -3.5, concepto: "Rotura", observacion: null },
    });
  });
  it.each([
    [{ fecha: "2026-02-31" }, "fecha"],
    [{ sentido: "x" }, "entrada o una salida"],
    [{ cantidad: "0" }, "mayor que cero"],
    [{ concepto: " " }, "concepto"],
  ])("rechaza %o", (cambio, texto) => {
    expect(validarAjusteStock({ ...base, ...cambio })).toEqual({ error: expect.stringContaining(texto) });
  });
  it("el mínimo vacío se saca", () => {
    expect(validarMinimo("")).toEqual({ datos: null });
    expect(validarMinimo("10")).toEqual({ datos: 10 });
    expect(validarMinimo("x")).toHaveProperty("error");
  });
});

describe("conteo", () => {
  const renglon = { tipo: "materia_prima", articuloId: ID, nombre: "Soga", cantidad: "0" };
  const base = { fecha: "2026-12-31", concepto: "Conteo", observacion: "", renglones: [renglon] };
  it("cero es una cantidad contada y el vacío no se contó", () => {
    const vacio = { ...renglon, articuloId: OTRO, cantidad: "" };
    expect(validarConteo({ ...base, renglones: [renglon, vacio] })).toMatchObject({
      datos: { items: [{ tipo: "materia_prima", articulo_id: ID, cantidad: 0 }] },
    });
    expect(validarConteo({ ...base, renglones: [vacio] })).toEqual({ error: expect.stringContaining("al menos un") });
  });
  it("nombra el artículo con error", () => {
    expect(validarConteo({ ...base, renglones: [{ ...renglon, cantidad: "x" }] })).toEqual({
      error: expect.stringContaining("Soga"),
    });
    expect(validarConteo({ ...base, renglones: [renglon, renglon] })).toEqual({ error: "Soga está repetido." });
  });
});

describe("producción", () => {
  const consumo = { tipo: "producto", articuloId: OTRO, nombre: "Correa", cantidad: "48" };
  const base = { fecha: "2026-12-31", productoId: ID, cantidad: "24", observacion: "", consumos: [consumo] };
  it("arma los datos para guardar", () => {
    expect(validarProduccion(base)).toEqual({
      datos: {
        fecha: "2026-12-31",
        productoId: ID,
        cantidad: 24,
        observacion: null,
        consumos: [{ tipo: "producto", articulo_id: OTRO, cantidad: 48 }],
      },
    });
  });
  it.each([
    [{ productoId: "" }, "qué se fabricó"],
    [{ cantidad: "0" }, "mayor que cero"],
    [{ consumos: [] }, "no consume nada"],
    [{ consumos: [{ ...consumo, cantidad: "0" }] }, "no consume nada"],
    [{ consumos: [{ ...consumo, cantidad: "" }] }, "Correa"],
  ])("rechaza %o", (cambio, texto) => {
    expect(validarProduccion({ ...base, ...cambio })).toEqual({ error: expect.stringContaining(texto) });
  });
});

describe("movimientos y errores", () => {
  it("cada documento enlaza a su página y el ajuste no", () => {
    expect(enlaceOrigenStock({ origen: "consumo", origen_id: ID })).toBe(`/stock/producciones/${ID}`);
    expect(enlaceOrigenStock({ origen: "remito_venta", origen_id: ID })).toBe(`/remitos/${ID}`);
    expect(enlaceOrigenStock({ origen: "ajuste", origen_id: ID })).toBeNull();
  });
  it("traduce los códigos propios y conserva los que traen datos", () => {
    expect(mensajeErrorStock({ code: "ST002", message: "x" }, "guardar")).toContain("fecha de inicio");
    expect(mensajeErrorStock({ code: "ST003", message: "anterior al 01/01" }, "guardar")).toBe("anterior al 01/01");
    expect(mensajeErrorStock({ code: "XX", message: "falla" }, "guardar")).toBe("No se pudo guardar: falla");
  });
});
