import Link from "next/link";
import { Encabezado, Kpi, Tarjeta, Vacio } from "@/components/ui";
import { fecha, pesos } from "@/lib/formato";
import {
  consultaPeriodo,
  leerPeriodo,
  mesActualArgentina,
  nombreMes,
  nombrePeriodo,
  resumirIva,
  sumar,
  totalizarFilas,
  type FilaIva,
  type FilaRetencion,
} from "@/lib/iva/iva";
import { cargarIva } from "./datos";

export const dynamic = "force-dynamic";

const IMPORTE = "whitespace-nowrap text-right tabular-nums";

function Detalle({
  titulo,
  descripcion,
  contraparte,
  ruta,
  filas,
  conPercepcion = false,
}: {
  titulo: string;
  descripcion: string;
  contraparte: string;
  /** Listado del que sale el comprobante: el enlace va a `ruta/id`. */
  ruta: string;
  filas: FilaIva[];
  conPercepcion?: boolean;
}) {
  const total = totalizarFilas(filas);
  return (
    <Tarjeta titulo={`${titulo} (${filas.length})`} descripcion={descripcion} className="mt-4">
      <div className="overflow-x-auto">
        <table className="tabla">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Comprobante</th>
              <th>{contraparte}</th>
              <th className="text-right">Neto gravado</th>
              <th className="text-right">No gravado / exento</th>
              <th className="text-right">IVA</th>
              {conPercepcion && <th className="text-right">Percepción IVA</th>}
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 && (
              <Vacio mensaje="No hay comprobantes en los meses seleccionados." colSpan={conPercepcion ? 8 : 7} />
            )}
            {filas.map((f) => (
              <tr key={f.id}>
                <td className="whitespace-nowrap">{fecha(f.fecha)}</td>
                <td className="whitespace-nowrap tabular-nums">
                  <Link href={`${ruta}/${f.id}`} className="font-medium text-marca-700 hover:underline">
                    {f.comprobante}
                  </Link>
                </td>
                <td>{f.nombre}</td>
                <td className={IMPORTE}>{pesos(f.neto)}</td>
                <td className={IMPORTE}>{pesos(f.noGravado)}</td>
                <td className={IMPORTE}>{pesos(f.iva)}</td>
                {conPercepcion && <td className={IMPORTE}>{pesos(f.percepcionIva)}</td>}
                <td className={IMPORTE}>{pesos(f.total)}</td>
              </tr>
            ))}
          </tbody>
          {filas.length > 0 && (
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={3}>Total</td>
                <td className={IMPORTE}>{pesos(total.neto)}</td>
                <td className={IMPORTE}>{pesos(total.noGravado)}</td>
                <td className={IMPORTE}>{pesos(total.iva)}</td>
                {conPercepcion && <td className={IMPORTE}>{pesos(total.percepcionIva)}</td>}
                <td className={IMPORTE}>{pesos(total.total)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </Tarjeta>
  );
}

function Retenciones({ filas }: { filas: FilaRetencion[] }) {
  return (
    <Tarjeta
      titulo={`Retenciones de IVA (${filas.length})`}
      descripcion="Las que practicaron los clientes, cargadas en recibos emitidos. El mes es el de la fecha de la retención."
      className="mt-4"
    >
      <div className="overflow-x-auto">
        <table className="tabla">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Certificado</th>
              <th>Cliente</th>
              <th>Recibo</th>
              <th className="text-right">Importe</th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 && <Vacio mensaje="No hay retenciones de IVA en los meses seleccionados." colSpan={5} />}
            {filas.map((f) => (
              <tr key={f.id}>
                <td className="whitespace-nowrap">{fecha(f.fecha)}</td>
                <td>{f.certificado}</td>
                <td>{f.nombre}</td>
                <td className="whitespace-nowrap tabular-nums">
                  <Link href={`/cobranzas/${f.reciboId}`} className="font-medium text-marca-700 hover:underline">
                    {f.recibo}
                  </Link>
                </td>
                <td className={IMPORTE}>{pesos(f.importe)}</td>
              </tr>
            ))}
          </tbody>
          {filas.length > 0 && (
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={4}>Total</td>
                <td className={IMPORTE}>{pesos(sumar(filas.map((f) => f.importe)))}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </Tarjeta>
  );
}

export default async function IvaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const periodo = leerPeriodo(await searchParams, mesActualArgentina());
  const { ventas, compras, retenciones, error } = await cargarIva(periodo);
  if (error) return <p className="text-sm text-red-700">Error al cargar el IVA: {error}</p>;
  const { meses, total } = resumirIva(periodo, ventas, compras, retenciones);

  return (
    <>
      <Encabezado
        titulo="IVA"
        descripcion="IVA ventas, IVA compras y retenciones de IVA por mes, según la fecha de cada comprobante. Las notas de crédito restan."
        acciones={
          // <a> y no <Link>: es una descarga, no una pantalla.
          <a href={`/iva/excel?${consultaPeriodo(periodo)}`} className="boton-secundario">
            Descargar Excel
          </a>
        }
      />

      <form method="get" className="tarjeta mb-4 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="etiqueta" htmlFor="filtro-desde">
            Desde
          </label>
          <input
            key={periodo.desde}
            id="filtro-desde"
            name="desde"
            type="month"
            required
            placeholder="aaaa-mm"
            defaultValue={periodo.desde}
            className="campo"
          />
        </div>
        <div>
          <label className="etiqueta" htmlFor="filtro-hasta">
            Hasta
          </label>
          <input
            key={periodo.hasta}
            id="filtro-hasta"
            name="hasta"
            type="month"
            required
            placeholder="aaaa-mm"
            defaultValue={periodo.hasta}
            className="campo"
          />
        </div>
        <button type="submit" className="boton-primario">
          Ver
        </button>
      </form>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Kpi etiqueta="IVA ventas" valor={pesos(total.ventas)} />
        <Kpi etiqueta="IVA compras" valor={pesos(total.compras)} />
        <Kpi etiqueta="Diferencia" valor={pesos(total.diferencia)} detalle="IVA ventas menos IVA compras" acento />
        <Kpi etiqueta="Percepciones de IVA" valor={pesos(total.percepciones)} detalle="En compras; no se descuentan de la diferencia" />
        <Kpi etiqueta="Retenciones de IVA" valor={pesos(total.retenciones)} detalle="En cobranzas; no se descuentan de la diferencia" />
      </div>

      <Tarjeta titulo={`Resumen: ${nombrePeriodo(periodo)}`}>
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Mes</th>
                <th className="text-right">IVA ventas</th>
                <th className="text-right">IVA compras</th>
                <th className="text-right">Diferencia</th>
                <th className="text-right">Percepciones de IVA</th>
                <th className="text-right">Retenciones de IVA</th>
              </tr>
            </thead>
            <tbody>
              {meses.map((m) => (
                <tr key={m.mes}>
                  <td className="first-letter:uppercase">{nombreMes(m.mes)}</td>
                  <td className={IMPORTE}>{pesos(m.ventas)}</td>
                  <td className={IMPORTE}>{pesos(m.compras)}</td>
                  <td className={IMPORTE}>{pesos(m.diferencia)}</td>
                  <td className={IMPORTE}>{pesos(m.percepciones)}</td>
                  <td className={IMPORTE}>{pesos(m.retenciones)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      <Detalle
        titulo="IVA ventas"
        descripcion="Comprobantes A y B autorizados. No incluye los X ni los de homologación."
        contraparte="Cliente"
        ruta="/comprobantes"
        filas={ventas}
      />
      <Detalle
        titulo="IVA compras"
        descripcion="Comprobantes confirmados. Los B y C no discriminan IVA."
        contraparte="Proveedor"
        ruta="/compras/comprobantes"
        filas={compras}
        conPercepcion
      />
      <Retenciones filas={retenciones} />
    </>
  );
}
