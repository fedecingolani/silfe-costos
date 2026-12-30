/**
 * IVA ventas, IVA compras y retenciones de IVA por mes: período que llega por
 * la URL, detalle y resumen mensual. El mes es el de la fecha del comprobante y
 * las notas de crédito restan.
 */
import { formatearNumero } from "@/lib/comprobantes/numero";
import { numeroComprobanteCompra } from "@/lib/compras/comprobantes/numero";
import type { ClaseComprobante, LetraComprobante, LetraCompra, TipoComprobanteCompra } from "@/lib/tipos";

/** Meses yyyy-mm, los dos incluidos. */
export type Periodo = { desde: string; hasta: string };

const MES = /^20\d{2}-(0[1-9]|1[0-2])$/;

function leerMes(valor: string | string[] | undefined): string {
  const texto = (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
  return MES.test(texto) ? texto : "";
}

/** Período de la URL. Sin meses válidos, el mes actual; con uno solo, ese mes. */
export function leerPeriodo(
  parametros: { desde?: string | string[]; hasta?: string | string[] },
  mesActual: string,
): Periodo {
  const a = leerMes(parametros.desde);
  const b = leerMes(parametros.hasta);
  const desde = a || b || mesActual;
  const hasta = b || a || mesActual;
  return desde <= hasta ? { desde, hasta } : { desde: hasta, hasta: desde };
}

/** Mes en curso (yyyy-mm) en Argentina. */
export function mesActualArgentina(ahora = new Date()): string {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).slice(0, 7);
}

export function consultaPeriodo(periodo: Periodo): string {
  return new URLSearchParams(periodo).toString();
}

/** Primer y último día del período (yyyy-mm-dd). */
export function rangoFechas({ desde, hasta }: Periodo): { desde: string; hasta: string } {
  const [anio, mes] = hasta.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return { desde: `${desde}-01`, hasta: `${hasta}-${ultimoDia}` };
}

export function mesesDelPeriodo({ desde, hasta }: Periodo): string[] {
  const meses: string[] = [];
  let [anio, mes] = desde.split("-").map(Number);
  for (;;) {
    const actual = `${anio}-${String(mes).padStart(2, "0")}`;
    if (actual > hasta) return meses;
    meses.push(actual);
    mes += 1;
    if (mes > 12) {
      mes = 1;
      anio += 1;
    }
  }
}

/** "noviembre de 2026" */
export function nombreMes(mes: string): string {
  return new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${mes}-01T00:00:00Z`),
  );
}

export function nombrePeriodo({ desde, hasta }: Periodo): string {
  return desde === hasta ? nombreMes(desde) : `${nombreMes(desde)} a ${nombreMes(hasta)}`;
}

// ----- Detalle -----------------------------------------------------------

/** Importe de la base: numeric puede llegar como texto. */
type Importe = number | string;

export type VentaIva = {
  id: string;
  fecha: string;
  clase: ClaseComprobante;
  letra: LetraComprobante;
  punto_venta: number;
  numero: number;
  neto: Importe;
  no_gravado: Importe;
  iva: Importe;
  total: Importe;
  receptor_razon_social: string | null;
  receptor_doc_nro: string | null;
  cliente: { razon_social: string } | null;
};

export type CompraIva = {
  id: string;
  fecha: string;
  tipo: TipoComprobanteCompra;
  letra: LetraCompra;
  punto_venta: number;
  numero: number;
  neto_gravado: Importe;
  no_gravado: Importe;
  exento: Importe;
  iva: Importe;
  percepcion_iva: Importe;
  total: Importe;
  proveedor: { nombre: string; cuit: string | null } | null;
};

/** Comprobante listo para mostrar, con signo: las notas de crédito van en negativo. */
export type FilaIva = {
  id: string;
  fecha: string;
  comprobante: string;
  nombre: string;
  cuit: string | null;
  neto: number;
  /** No gravado más exento. */
  noGravado: number;
  iva: number;
  /** Percepción de IVA del comprobante; siempre 0 en ventas. */
  percepcionIva: number;
  total: number;
};

const aCentavos = (importe: Importe) => Math.round(Number(importe) * 100);

/** Suma en centavos, para no arrastrar errores de coma flotante. */
export function sumar(importes: readonly Importe[]): number {
  return importes.reduce<number>((suma, importe) => suma + aCentavos(importe), 0) / 100;
}

/** Importe con signo; evita el -0. */
function conSigno(importe: number, resta: boolean): number {
  return resta && importe !== 0 ? -importe : importe;
}

const ABREVIATURAS_VENTA: Record<ClaseComprobante, string> = { factura: "FC", nota_credito: "NC", nota_debito: "ND" };

export function filaVenta(c: VentaIva): FilaIva {
  const resta = c.clase === "nota_credito";
  return {
    id: c.id,
    fecha: c.fecha,
    comprobante: `${ABREVIATURAS_VENTA[c.clase]} ${formatearNumero(c.letra, c.punto_venta, Number(c.numero))}`,
    nombre: c.receptor_razon_social ?? c.cliente?.razon_social ?? "—",
    // ARCA usa "0" para un consumidor final sin identificar.
    cuit: c.receptor_doc_nro && c.receptor_doc_nro !== "0" ? c.receptor_doc_nro : null,
    neto: conSigno(Number(c.neto), resta),
    noGravado: conSigno(Number(c.no_gravado), resta),
    iva: conSigno(Number(c.iva), resta),
    percepcionIva: 0,
    total: conSigno(Number(c.total), resta),
  };
}

export function filaCompra(c: CompraIva): FilaIva {
  const resta = c.tipo === "nota_credito";
  return {
    id: c.id,
    fecha: c.fecha,
    comprobante: numeroComprobanteCompra(c),
    nombre: c.proveedor?.nombre ?? "—",
    cuit: c.proveedor?.cuit ?? null,
    neto: conSigno(Number(c.neto_gravado), resta),
    noGravado: conSigno(sumar([c.no_gravado, c.exento]), resta),
    iva: conSigno(Number(c.iva), resta),
    percepcionIva: conSigno(Number(c.percepcion_iva), resta),
    total: conSigno(Number(c.total), resta),
  };
}

export type TotalesFilas = Pick<FilaIva, "neto" | "noGravado" | "iva" | "percepcionIva" | "total">;

export function totalizarFilas(filas: readonly FilaIva[]): TotalesFilas {
  return {
    neto: sumar(filas.map((f) => f.neto)),
    noGravado: sumar(filas.map((f) => f.noGravado)),
    iva: sumar(filas.map((f) => f.iva)),
    percepcionIva: sumar(filas.map((f) => f.percepcionIva)),
    total: sumar(filas.map((f) => f.total)),
  };
}

// ----- Retenciones -------------------------------------------------------

/** Medio de pago de un recibo: retención de IVA que practicó el cliente. */
export type RetencionIva = {
  id: string;
  importe: Importe;
  certificado: string;
  fecha_retencion: string;
  recibo: {
    id: string;
    numero_texto: string | null;
    cliente: { razon_social: string; cuit: string | null } | null;
  };
};

export type FilaRetencion = {
  id: string;
  /** Fecha de la retención (la del certificado), que puede no ser la del recibo. */
  fecha: string;
  certificado: string;
  nombre: string;
  cuit: string | null;
  reciboId: string;
  recibo: string;
  importe: number;
};

export function filaRetencion(m: RetencionIva): FilaRetencion {
  return {
    id: m.id,
    fecha: m.fecha_retencion,
    certificado: m.certificado,
    nombre: m.recibo.cliente?.razon_social ?? "—",
    cuit: m.recibo.cliente?.cuit ?? null,
    reciboId: m.recibo.id,
    recibo: m.recibo.numero_texto ?? "—",
    importe: Number(m.importe),
  };
}

// ----- Resumen -----------------------------------------------------------

export type TotalesIva = {
  ventas: number;
  compras: number;
  /** IVA ventas − IVA compras. No descuenta percepciones ni retenciones. */
  diferencia: number;
  /** Percepciones de IVA en compras. */
  percepciones: number;
  /** Retenciones de IVA sufridas en cobranzas. */
  retenciones: number;
};

function totalesIva(
  ventas: readonly FilaIva[],
  compras: readonly FilaIva[],
  retenciones: readonly FilaRetencion[],
): TotalesIva {
  const ivaVentas = sumar(ventas.map((f) => f.iva));
  const ivaCompras = sumar(compras.map((f) => f.iva));
  return {
    ventas: ivaVentas,
    compras: ivaCompras,
    diferencia: (aCentavos(ivaVentas) - aCentavos(ivaCompras)) / 100,
    percepciones: sumar(compras.map((f) => f.percepcionIva)),
    retenciones: sumar(retenciones.map((f) => f.importe)),
  };
}

/** Un renglón por mes del período, también los que no tienen comprobantes. */
export function resumirIva(
  periodo: Periodo,
  ventas: readonly FilaIva[],
  compras: readonly FilaIva[],
  retenciones: readonly FilaRetencion[],
): { meses: ({ mes: string } & TotalesIva)[]; total: TotalesIva } {
  const delMes = <T extends { fecha: string }>(filas: readonly T[], mes: string) => filas.filter((f) => f.fecha.startsWith(mes));
  return {
    meses: mesesDelPeriodo(periodo).map((mes) => ({
      mes,
      ...totalesIva(delMes(ventas, mes), delMes(compras, mes), delMes(retenciones, mes)),
    })),
    total: totalesIva(ventas, compras, retenciones),
  };
}

// ----- Carga -------------------------------------------------------------

/**
 * Trae todas las páginas de una consulta: PostgREST corta cada respuesta en
 * 1000 filas sin avisar y un total de IVA parcial sería un dato falso.
 */
export async function traerTodo<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  tamano = 1000,
): Promise<{ filas: T[]; error: string | null }> {
  const filas: T[] = [];
  for (;;) {
    const { data, error } = await pagina(filas.length, filas.length + tamano - 1);
    if (error) return { filas: [], error: error.message };
    filas.push(...(data ?? []));
    if ((data?.length ?? 0) < tamano) return { filas, error: null };
  }
}
