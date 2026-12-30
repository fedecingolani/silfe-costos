import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { generarExcelIva } from "./excel";
import {
  consultaPeriodo,
  filaCompra,
  filaRetencion,
  filaVenta,
  leerPeriodo,
  mesesDelPeriodo,
  nombrePeriodo,
  rangoFechas,
  resumirIva,
  traerTodo,
} from "./iva";

const venta = {
  id: "v1",
  fecha: "2026-11-05",
  clase: "factura" as const,
  letra: "A" as const,
  punto_venta: 7,
  numero: 361,
  neto: "1000.10",
  no_gravado: "0",
  iva: "210.02",
  total: "1210.12",
  receptor_razon_social: "Cliente al autorizar",
  receptor_doc_nro: "30111111118",
  cliente: { razon_social: "Cliente hoy" },
};

const compra = {
  id: "c1",
  fecha: "2026-11-30",
  tipo: "factura" as const,
  letra: "A" as const,
  punto_venta: 3,
  numero: 12,
  neto_gravado: "500",
  no_gravado: "10",
  exento: "5",
  iva: "105",
  percepcion_iva: "15",
  total: "635",
  proveedor: { nombre: "Proveedor", cuit: "30222222229" },
};

const retencion = {
  id: "m1",
  importe: "40.50",
  certificado: "0001-123",
  fecha_retencion: "2026-12-02",
  recibo: {
    id: "r1",
    numero_texto: "R-00001-00000009",
    fecha: "2026-11-28",
    cliente: { razon_social: "Cliente", cuit: "30111111118" },
  },
};

describe("período", () => {
  it("sin parámetros o con valores inválidos usa el mes actual", () => {
    expect(leerPeriodo({}, "2026-12")).toEqual({ desde: "2026-12", hasta: "2026-12" });
    expect(leerPeriodo({ desde: "2026-13", hasta: "x" }, "2026-12")).toEqual({ desde: "2026-12", hasta: "2026-12" });
  });

  it("con un solo mes, el período es ese mes", () => {
    expect(leerPeriodo({ desde: "2026-10" }, "2026-12")).toEqual({ desde: "2026-10", hasta: "2026-10" });
    expect(leerPeriodo({ hasta: "2026-10" }, "2026-12")).toEqual({ desde: "2026-10", hasta: "2026-10" });
  });

  it("ordena los meses invertidos", () => {
    expect(leerPeriodo({ desde: "2026-12", hasta: "2026-10" }, "2026-12")).toEqual({ desde: "2026-10", hasta: "2026-12" });
  });

  it("va del primer al último día, con años bisiestos", () => {
    expect(rangoFechas({ desde: "2028-01", hasta: "2028-02" })).toEqual({ desde: "2028-01-01", hasta: "2028-02-29" });
  });

  it("enumera los meses cruzando el año", () => {
    expect(mesesDelPeriodo({ desde: "2026-11", hasta: "2027-02" })).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("arma el nombre y la consulta", () => {
    expect(nombrePeriodo({ desde: "2026-11", hasta: "2026-11" })).toBe("noviembre de 2026");
    expect(nombrePeriodo({ desde: "2026-11", hasta: "2026-12" })).toBe("noviembre de 2026 a diciembre de 2026");
    expect(consultaPeriodo({ desde: "2026-11", hasta: "2026-12" })).toBe("desde=2026-11&hasta=2026-12");
  });
});

describe("filas", () => {
  it("usa los datos del receptor guardados al autorizar", () => {
    expect(filaVenta(venta)).toMatchObject({ nombre: "Cliente al autorizar", cuit: "30111111118", iva: 210.02 });
  });

  it("las notas de crédito restan y las de débito suman", () => {
    expect(filaVenta({ ...venta, clase: "nota_credito" })).toMatchObject({ neto: -1000.1, noGravado: 0, iva: -210.02, total: -1210.12 });
    expect(filaVenta({ ...venta, clase: "nota_debito" }).iva).toBe(210.02);
    expect(filaCompra({ ...compra, tipo: "nota_credito" })).toMatchObject({ iva: -105, percepcionIva: -15 });
  });

  it("en compras junta no gravado y exento", () => {
    expect(filaCompra(compra)).toMatchObject({ neto: 500, noGravado: 15, iva: 105, percepcionIva: 15, total: 635 });
  });
});

describe("retenciones", () => {
  it("toma la fecha de la retención, no la del recibo", () => {
    expect(filaRetencion(retencion)).toEqual({
      id: "m1",
      fecha: "2026-12-02",
      certificado: "0001-123",
      nombre: "Cliente",
      cuit: "30111111118",
      reciboId: "r1",
      recibo: "R-00001-00000009",
      importe: 40.5,
    });
  });
});

describe("resumen", () => {
  it("agrupa por mes, incluye los meses vacíos y suma sin errores de coma flotante", () => {
    const ventas = [0.1, 0.2].map((iva) => filaVenta({ ...venta, iva }));
    const { meses, total } = resumirIva({ desde: "2026-11", hasta: "2026-12" }, ventas, [filaCompra(compra)], [filaRetencion(retencion)]);
    expect(meses).toEqual([
      { mes: "2026-11", ventas: 0.3, compras: 105, diferencia: -104.7, percepciones: 15, retenciones: 0 },
      { mes: "2026-12", ventas: 0, compras: 0, diferencia: 0, percepciones: 0, retenciones: 40.5 },
    ]);
    expect(total).toEqual({ ventas: 0.3, compras: 105, diferencia: -104.7, percepciones: 15, retenciones: 40.5 });
  });
});

describe("traerTodo", () => {
  it("pide páginas hasta completar", async () => {
    const datos = [1, 2, 3, 4, 5];
    const r = await traerTodo(async (d, h) => ({ data: datos.slice(d, h + 1), error: null }), 2);
    expect(r).toEqual({ filas: datos, error: null });
  });

  it("ante un error no devuelve un resultado parcial", async () => {
    const r = await traerTodo<number>(
      async (d) => (d === 0 ? { data: [1, 2], error: null } : { data: null, error: { message: "falló" } }),
      2,
    );
    expect(r).toEqual({ filas: [], error: "falló" });
  });
});

describe("Excel", () => {
  it("genera el resumen y el detalle de ventas y compras con sus totales", () => {
    const periodo = { desde: "2026-11", hasta: "2026-11" };
    const ventas = [filaVenta(venta), filaVenta({ ...venta, clase: "nota_credito", iva: "10.02" })];
    const libro = XLSX.read(generarExcelIva(periodo, ventas, [filaCompra(compra)], [filaRetencion(retencion)]));
    expect(libro.SheetNames).toEqual(["Resumen", "IVA ventas", "IVA compras", "Retenciones de IVA"]);
    const filas = (hoja: string) => XLSX.utils.sheet_to_json<unknown[]>(libro.Sheets[hoja], { header: 1 });
    expect(filas("Resumen").at(-1)).toEqual(["Total", 200, 105, 95, 15, 40.5]);
    expect(filas("IVA ventas").at(-1)?.[6]).toBe(200);
    expect(filas("IVA compras").at(-1)?.slice(4)).toEqual([500, 15, 105, 15, 635]);
    expect(filas("Retenciones de IVA").at(-1)?.[5]).toBe(40.5);
  });
});
