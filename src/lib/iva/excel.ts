import * as XLSX from "xlsx";
import { nombreMes, nombrePeriodo, resumirIva, totalizarFilas, type FilaIva, type Periodo } from "./iva";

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

/** Excel del período: resumen por mes, detalle de ventas y detalle de compras. */
export function generarExcelIva(periodo: Periodo, ventas: readonly FilaIva[], compras: readonly FilaIva[]): Uint8Array {
  const { meses, total } = resumirIva(periodo, ventas, compras);
  const nombre = nombrePeriodo(periodo);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    libro,
    crearHoja(
      `IVA: ${nombre}`,
      ["Mes", "IVA ventas", "IVA compras", "Diferencia", "Percepciones de IVA"],
      [
        ...meses.map((m) => [nombreMes(m.mes), m.ventas, m.compras, m.diferencia, m.percepciones]),
        ["Total", total.ventas, total.compras, total.diferencia, total.percepciones],
      ],
      [22, 16, 16, 16, 20],
    ),
    "Resumen",
  );
  XLSX.utils.book_append_sheet(libro, hojaDetalle(`IVA ventas: ${nombre}`, "Cliente", ventas, false), "IVA ventas");
  XLSX.utils.book_append_sheet(libro, hojaDetalle(`IVA compras: ${nombre}`, "Proveedor", compras, true), "IVA compras");
  const salida: ArrayBuffer = XLSX.write(libro, { type: "array", bookType: "xlsx" });
  return new Uint8Array(salida);
}
