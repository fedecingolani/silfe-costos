import * as XLSX from "xlsx";
import {
  nombreMes,
  nombrePeriodo,
  resumirIva,
  sumar,
  totalizarFilas,
  type FilaIva,
  type FilaRetencion,
  type Periodo,
} from "./iva";

type Celda = string | number | null;

/** Hoja con título, línea en blanco, encabezados y filas; los números llevan formato de importe. */
function crearHoja(titulo: string, encabezados: string[], filas: Celda[][], anchos: number[]): XLSX.WorkSheet {
  const hoja = XLSX.utils.aoa_to_sheet([[titulo], [], encabezados, ...filas]);
  for (const [clave, celda] of Object.entries(hoja)) {
    if (!clave.startsWith("!") && celda.t === "n") celda.z = "#,##0.00";
  }
  hoja["!cols"] = anchos.map((wch) => ({ wch }));
  return hoja;
}

/** yyyy-mm-dd → dd/mm/aaaa */
function fechaCorta(fecha: string): string {
  return fecha.split("-").reverse().join("/");
}

function hojaDetalle(titulo: string, contraparte: string, filas: readonly FilaIva[], conPercepcion: boolean) {
  const importes = (f: Pick<FilaIva, "neto" | "noGravado" | "iva" | "percepcionIva" | "total">): Celda[] => [
    f.neto,
    f.noGravado,
    f.iva,
    ...(conPercepcion ? [f.percepcionIva] : []),
    f.total,
  ];
  return crearHoja(
    titulo,
    [
      "Fecha",
      "Comprobante",
      contraparte,
      "CUIT / documento",
      "Neto gravado",
      "No gravado / exento",
      "IVA",
      ...(conPercepcion ? ["Percepción IVA"] : []),
      "Total",
    ],
    [
      ...filas.map((f) => [fechaCorta(f.fecha), f.comprobante, f.nombre, f.cuit, ...importes(f)]),
      ["Total", null, null, null, ...importes(totalizarFilas(filas))],
    ],
    [12, 24, 40, 18, 16, 20, 16, 16, 16],
  );
}

function hojaRetenciones(titulo: string, filas: readonly FilaRetencion[]) {
  return crearHoja(
    titulo,
    ["Fecha", "Certificado", "Cliente", "CUIT", "Recibo", "Importe"],
    [
      ...filas.map((f) => [fechaCorta(f.fecha), f.certificado, f.nombre, f.cuit, f.recibo, f.importe]),
      ["Total", null, null, null, null, sumar(filas.map((f) => f.importe))],
    ],
    [12, 24, 40, 18, 20, 16],
  );
}

/** Excel del período: resumen por mes y detalle de ventas, compras y retenciones. */
export function generarExcelIva(
  periodo: Periodo,
  ventas: readonly FilaIva[],
  compras: readonly FilaIva[],
  retenciones: readonly FilaRetencion[],
): Uint8Array {
  const { meses, total } = resumirIva(periodo, ventas, compras, retenciones);
  const nombre = nombrePeriodo(periodo);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    libro,
    crearHoja(
      `IVA: ${nombre}`,
      ["Mes", "IVA ventas", "IVA compras", "Diferencia", "Percepciones de IVA", "Retenciones de IVA"],
      [
        ...meses.map((m) => [nombreMes(m.mes), m.ventas, m.compras, m.diferencia, m.percepciones, m.retenciones]),
        ["Total", total.ventas, total.compras, total.diferencia, total.percepciones, total.retenciones],
      ],
      [22, 16, 16, 16, 20, 20],
    ),
    "Resumen",
  );
  XLSX.utils.book_append_sheet(libro, hojaDetalle(`IVA ventas: ${nombre}`, "Cliente", ventas, false), "IVA ventas");
  XLSX.utils.book_append_sheet(libro, hojaDetalle(`IVA compras: ${nombre}`, "Proveedor", compras, true), "IVA compras");
  XLSX.utils.book_append_sheet(libro, hojaRetenciones(`Retenciones de IVA: ${nombre}`, retenciones), "Retenciones de IVA");
  const salida: ArrayBuffer = XLSX.write(libro, { type: "array", bookType: "xlsx" });
  return new Uint8Array(salida);
}
