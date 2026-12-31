import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Migas, Pastilla, Tarjeta, Vacio } from "@/components/ui";
import { fecha, numero } from "@/lib/formato";
import { hoyArgentina } from "@/lib/clientes/seguimiento";
import { rangoMovimientosCuenta } from "@/lib/finanzas/movimientos";
import { grupoDe, NOMBRES_GRUPO_STOCK, rutaArticulo, tipoDeSegmento } from "@/lib/stock/articulos";
import { enlaceOrigenStock, nombreOrigenStock } from "@/lib/stock/movimientos";
import { esUuid } from "@/lib/stock/validacion";
import { CantidadStock } from "../../CantidadStock";
import { cargarAjustesAnulados, cargarInicio, cargarMovimientosStock, cargarSaldo, LIMITE_MOVIMIENTOS } from "../../datos";
import { AnularRegistro, RegistrarAjusteStock, StockMinimo } from "../../dialogos";

export const dynamic = "force-dynamic";

export default async function ArticuloStockPage({
  params,
  searchParams,
}: {
  params: Promise<{ tipo: string; id: string }>;
  searchParams: Promise<{ desde?: string; hasta?: string }>;
}) {
  const { tipo: segmento, id } = await params;
  const tipo = tipoDeSegmento(segmento);
  if (!tipo || !esUuid(id)) notFound();
  const hoy = hoyArgentina();
  const { desde, hasta } = rangoMovimientosCuenta(await searchParams, hoy);
  const supabase = await createClient();
  const [config, saldo, movimientos, anulados] = await Promise.all([
    cargarInicio(supabase),
    cargarSaldo(supabase, tipo, id),
    cargarMovimientosStock(supabase, tipo, id, desde, hasta),
    cargarAjustesAnulados(supabase, tipo, id, desde, hasta),
  ]);
  if (saldo === null) notFound();
  const error = [config, saldo, movimientos, anulados].find((v) => typeof v === "string");
  if (
    typeof config === "string" ||
    typeof saldo === "string" ||
    typeof movimientos === "string" ||
    typeof anulados === "string"
  ) {
    return <p className="text-sm text-red-700">{error as string}</p>;
  }
  const ruta = rutaArticulo(tipo, id);
  const ficha = tipo === "materia_prima" ? `/materias-primas/${id}` : `/productos/${id}`;

  return (
    <>
      <Migas items={[{ href: "/stock", texto: "Stock" }, { texto: saldo.nombre }]} />
      <Encabezado
        titulo={saldo.nombre}
        descripcion={`${saldo.codigo} · ${NOMBRES_GRUPO_STOCK[grupoDe(saldo)]}`}
        acciones={
          <>
            <Link href={ficha} className="boton-secundario">
              Ver ficha
            </Link>
            {config.inicio && <RegistrarAjusteStock tipo={tipo} articuloId={id} unidad={saldo.unidad} hoy={hoy} />}
          </>
        }
      />

      <Tarjeta className="mb-6">
        <dl className="grid gap-4 p-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">Stock actual</dt>
            <dd className="mt-0.5 text-lg tabular-nums">
              <CantidadStock saldo={saldo} />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">Mínimo</dt>
            <dd className="mt-0.5 text-sm">
              <span className="mr-2 tabular-nums">
                {saldo.stock_minimo === null ? "—" : `${numero(saldo.stock_minimo)} ${saldo.unidad}`}
              </span>
              <StockMinimo tipo={tipo} articuloId={id} unidad={saldo.unidad} minimo={saldo.stock_minimo} />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">Estado</dt>
            <dd className="mt-0.5 flex flex-wrap gap-1 text-sm">
              {saldo.stock < 0 ? (
                <Pastilla tono="rojo">Negativo</Pastilla>
              ) : saldo.bajo_minimo ? (
                <Pastilla tono="ambar">Bajo el mínimo</Pastilla>
              ) : (
                <Pastilla tono="verde">Sin avisos</Pastilla>
              )}
              {!saldo.activo && <Pastilla>Inactivo</Pastilla>}
            </dd>
          </div>
        </dl>
        {!config.inicio && (
          <p className="border-t border-stone-200 px-4 py-3 text-xs text-stone-500">
            Todavía no se lleva stock.{" "}
            <Link href="/stock" className="text-marca-700 hover:underline">
              Elegir la fecha de inicio
            </Link>
          </p>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Movimientos"
        descripcion={
          movimientos.length >= LIMITE_MOVIMIENTOS
            ? `Se muestran los ${LIMITE_MOVIMIENTOS} más recientes del rango: acotá las fechas.`
            : `Del más nuevo al más viejo, en ${saldo.unidad}. El saldo incluye lo anterior al rango. Lo anulado no cuenta.`
        }
      >
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-stone-200 p-4">
          <label className="block">
            <span className="etiqueta">Desde</span>
            <input name="desde" type="date" defaultValue={desde} className="campo" />
          </label>
          <label className="block">
            <span className="etiqueta">Hasta</span>
            <input name="hasta" type="date" defaultValue={hasta ?? ""} className="campo" />
          </label>
          <button type="submit" className="boton-secundario">
            Filtrar
          </button>
          <Link href={ruta} className="text-xs text-marca-700 hover:underline">
            Últimos 12 meses
          </Link>
        </form>
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Origen</th>
                <th>Detalle</th>
                <th className="num">Entrada</th>
                <th className="num">Salida</th>
                <th className="num">Saldo</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {movimientos.length === 0 && <Vacio mensaje="Sin movimientos en el rango." colSpan={7} />}
              {movimientos.map((m) => {
                const enlace = enlaceOrigenStock(m);
                return (
                  <tr key={`${m.origen}-${m.origen_id}`}>
                    <td className="whitespace-nowrap">
                      {fecha(m.fecha)}
                      {m.fecha > hoy && (
                        <span className="ml-2">
                          <Pastilla tono="ambar">Futuro</Pastilla>
                        </span>
                      )}
                    </td>
                    <td className="text-stone-500">{nombreOrigenStock(m.origen)}</td>
                    <td>
                      {enlace ? (
                        <Link href={enlace} className="text-marca-700 hover:underline">
                          {m.descripcion}
                        </Link>
                      ) : (
                        m.descripcion
                      )}
                      {m.observacion && <div className="text-xs text-stone-400">{m.observacion}</div>}
                    </td>
                    <td className="num">{m.entrada ? numero(m.entrada) : ""}</td>
                    <td className="num">{m.salida ? numero(m.salida) : ""}</td>
                    <td className={`num ${m.saldo < 0 ? "text-red-700" : ""}`}>{numero(m.saldo)}</td>
                    <td className="whitespace-nowrap text-right">
                      {m.origen === "ajuste" && (
                        <AnularRegistro registro="ajuste" id={m.origen_id} descripcion={m.descripcion} enTabla />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      {anulados.length > 0 && (
        <Tarjeta titulo="Ajustes anulados" descripcion="No cuentan en el stock." className="mt-6">
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th className="num">Cantidad</th>
                  <th>Motivo de la anulación</th>
                </tr>
              </thead>
              <tbody>
                {anulados.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap">{fecha(a.fecha)}</td>
                    <td>{a.concepto}</td>
                    <td className="num">{numero(a.cantidad)}</td>
                    <td className="text-stone-500">{a.motivo_anulacion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      )}
    </>
  );
}
