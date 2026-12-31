import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Kpi, Pastilla, Tarjeta, Vacio } from "@/components/ui";
import { fecha, numero } from "@/lib/formato";
import { hoyArgentina } from "@/lib/clientes/seguimiento";
import {
  filtrarSaldos,
  grupoDe,
  GRUPOS_STOCK,
  leerFiltros,
  NOMBRES_GRUPO_STOCK,
  rutaArticulo,
} from "@/lib/stock/articulos";
import { cargarInicio, cargarSaldos } from "./datos";
import { CantidadStock } from "./CantidadStock";
import { FechaInicio } from "./dialogos";

export const dynamic = "force-dynamic";

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; grupo?: string; avisos?: string }>;
}) {
  const filtros = leerFiltros(await searchParams);
  const supabase = await createClient();
  const [config, saldos] = await Promise.all([cargarInicio(supabase), cargarSaldos(supabase)]);
  if (typeof config === "string") return <p className="text-sm text-red-700">{config}</p>;
  if (typeof saldos === "string") return <p className="text-sm text-red-700">{saldos}</p>;
  const hoy = hoyArgentina();

  if (!config.inicio) {
    return (
      <>
        <Encabezado titulo="Stock" descripcion="Materias primas, subgrupos y productos terminados." />
        <Tarjeta className="max-w-2xl">
          <div className="space-y-3 p-5 text-sm text-stone-600">
            <p>Todavía no se lleva stock. Para empezar:</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Elegí la fecha de inicio. Lo anterior no cuenta.</li>
              <li>Cargá un conteo con lo que hay ese día.</li>
              <li>Registrá cada producción: descuenta los materiales y suma lo fabricado.</li>
            </ol>
            <p>Los remitos y las facturas mueven el stock solos.</p>
            <FechaInicio inicio={null} hoy={hoy} />
          </div>
        </Tarjeta>
      </>
    );
  }

  const lista = filtrarSaldos(saldos, filtros);
  const visibles = filtrarSaldos(saldos, leerFiltros({}));
  const negativos = visibles.filter((s) => s.stock < 0).length;
  const bajos = visibles.filter((s) => s.bajo_minimo && s.stock >= 0).length;
  const hayFiltros = Boolean(filtros.q || filtros.grupo || filtros.soloAvisos);

  return (
    <>
      <Encabezado
        titulo="Stock"
        descripcion="Se calcula con los remitos, las facturas, las producciones y los ajustes."
        acciones={
          <>
            <Link href="/stock/conteo" className="boton-secundario">
              Cargar conteo
            </Link>
            <Link href="/stock/producciones/nueva" className="boton-primario">
              + Registrar producción
            </Link>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Kpi etiqueta="Stock negativo" valor={String(negativos)} detalle="Falta cargar una entrada o una producción" />
        <Kpi etiqueta="Bajo el mínimo" valor={String(bajos)} detalle="Hay que comprar o fabricar" />
        <div className="tarjeta px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-stone-500">Se lleva desde</p>
          <p className="mt-1 text-xl font-semibold text-stone-900">{fecha(config.inicio)}</p>
          <FechaInicio inicio={config.inicio} hoy={hoy} />
        </div>
      </div>

      <form className="mb-4 flex flex-wrap items-center gap-2">
        <input
          name="q"
          defaultValue={filtros.q}
          placeholder="Buscar por nombre, código o categoría…"
          aria-label="Buscar"
          className="campo mt-0 max-w-xs"
        />
        <select name="grupo" defaultValue={filtros.grupo ?? ""} aria-label="Tipo de artículo" className="campo mt-0 max-w-52">
          <option value="">Todos</option>
          {GRUPOS_STOCK.map((g) => (
            <option key={g} value={g}>
              {NOMBRES_GRUPO_STOCK[g]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" name="avisos" value="1" defaultChecked={filtros.soloAvisos} />
          Sólo con aviso
        </label>
        <button className="boton-secundario">Filtrar</button>
        {hayFiltros && (
          <Link href="/stock" className="boton-secundario">
            Limpiar
          </Link>
        )}
      </form>

      <Tarjeta titulo={`${lista.length} ${lista.length === 1 ? "artículo" : "artículos"}`}>
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Código</th>
                <th>Artículo</th>
                <th>Tipo</th>
                <th className="num">Stock</th>
                <th className="num">Mínimo</th>
                <th>Último movimiento</th>
                <th>Aviso</th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 && <Vacio mensaje="No hay artículos para mostrar." colSpan={7} />}
              {lista.map((s) => (
                <tr key={`${s.tipo}-${s.articulo_id}`}>
                  <td className="font-mono text-xs text-stone-500">{s.codigo}</td>
                  <td>
                    <Link
                      href={rutaArticulo(s.tipo, s.articulo_id)}
                      className="font-medium text-stone-900 hover:text-marca-700 hover:underline"
                    >
                      {s.nombre}
                    </Link>
                    {s.categoria && <div className="text-xs text-stone-400">{s.categoria}</div>}
                  </td>
                  <td className="text-stone-500">{NOMBRES_GRUPO_STOCK[grupoDe(s)]}</td>
                  <td className="num">
                    <CantidadStock saldo={s} />
                  </td>
                  <td className="num text-stone-500">{s.stock_minimo === null ? "—" : numero(s.stock_minimo)}</td>
                  <td className="whitespace-nowrap text-stone-500">{fecha(s.ultimo_movimiento)}</td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {s.stock < 0 && <Pastilla tono="rojo">Negativo</Pastilla>}
                      {s.stock >= 0 && s.bajo_minimo && <Pastilla tono="ambar">Bajo el mínimo</Pastilla>}
                      {!s.activo && <Pastilla>Inactivo</Pastilla>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </>
  );
}
