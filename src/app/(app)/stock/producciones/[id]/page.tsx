import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Migas, Pastilla, Tarjeta } from "@/components/ui";
import { fecha, fechaHora, numero } from "@/lib/formato";
import { rutaArticulo } from "@/lib/stock/articulos";
import { esUuid } from "@/lib/stock/validacion";
import { cargarProduccion } from "../../datos";
import { AnularRegistro } from "../../dialogos";

export const dynamic = "force-dynamic";

export default async function ProduccionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esUuid(id)) notFound();
  const supabase = await createClient();
  const cargada = await cargarProduccion(supabase, id);
  if (typeof cargada === "string") return <p className="text-sm text-red-700">{cargada}</p>;
  if (!cargada) notFound();
  const { produccion: p, consumos } = cargada;
  const titulo = `Producción N° ${p.numero}`;

  return (
    <>
      <Migas items={[{ href: "/stock/producciones", texto: "Registro de producción" }, { texto: titulo }]} />
      <Encabezado
        titulo={titulo}
        descripcion={
          p.estado === "anulado"
            ? `Anulada el ${fechaHora(p.anulado_en)}: ${p.motivo_anulacion}`
            : "No se modifica. Si está mal, se anula y se registra de nuevo."
        }
        acciones={
          p.estado === "vigente" ? (
            <AnularRegistro registro="produccion" id={p.id} descripcion={titulo} />
          ) : (
            <Pastilla>Anulada</Pastilla>
          )
        }
      />
      <Tarjeta className="mb-4">
        <dl className="grid gap-4 p-4 text-sm sm:grid-cols-4">
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">Producto</dt>
            <dd className="mt-0.5">
              <Link href={rutaArticulo("producto", p.producto_id)} className="text-marca-700 hover:underline">
                {p.producto.codigo} — {p.producto.nombre}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">Cantidad</dt>
            <dd className="mt-0.5 tabular-nums">
              {numero(p.cantidad, 4)} {p.producto.unidad?.codigo ?? "u"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">Fecha</dt>
            <dd className="mt-0.5">{fecha(p.fecha)}</dd>
          </div>
          {p.observacion && (
            <div className="sm:col-span-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">Observación</dt>
              <dd className="mt-0.5">{p.observacion}</dd>
            </div>
          )}
        </dl>
      </Tarjeta>
      <Tarjeta titulo="Consumo" descripcion="Congelado al registrarla: cambiar la receta no lo altera.">
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Componente</th>
                <th className="num">Según receta</th>
                <th className="num">Usado</th>
                <th className="num">Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {consumos.map((c) => {
                const articulo = c.materia_prima ?? c.producto;
                if (!articulo) return null;
                const unidad = articulo.unidad?.codigo ?? "u";
                // La pantalla carga 4 decimales y la receta guarda 6: la diferencia de redondeo no se muestra.
                const diferencia = c.cantidad_receta === null ? null : Number((c.cantidad - c.cantidad_receta).toFixed(3));
                return (
                  <tr key={c.id}>
                    <td>
                      <Link
                        href={rutaArticulo(c.materia_prima ? "materia_prima" : "producto", articulo.id)}
                        className="text-marca-700 hover:underline"
                      >
                        {articulo.nombre}
                      </Link>
                      <div className="font-mono text-xs text-stone-400">{articulo.codigo}</div>
                    </td>
                    <td className="num text-stone-500">
                      {c.cantidad_receta === null ? "No estaba" : `${numero(c.cantidad_receta, 4)} ${unidad}`}
                    </td>
                    <td className="num">
                      {numero(c.cantidad, 4)} {unidad}
                    </td>
                    <td className="num text-stone-500">
                      {diferencia ? `${diferencia > 0 ? "+" : ""}${numero(diferencia, 3)}` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </>
  );
}
