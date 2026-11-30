import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Tarjeta, Vacio, Pastilla, Migas } from "@/components/ui";
import { fechaHora, numero, pesos, porcentaje } from "@/lib/formato";
import type { ListaPrecio, ListaPrecioItem } from "@/lib/tipos";
import { esUuid } from "@/lib/listas-precios/uuid";
import { nombreVersion } from "@/lib/listas-precios/versiones";

export const dynamic = "force-dynamic";

function diferencia(item: ListaPrecioItem): number | null {
  if (item.precio_sugerido === null || item.precio_sugerido <= 0) return null;
  return ((item.precio_final - item.precio_sugerido) / item.precio_sugerido) * 100;
}

export default async function ListaPrecioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esUuid(id)) notFound();
  const supabase = await createClient();

  const [{ data: lista, error: errorLista }, { data: itemsData, error: errorItems }] = await Promise.all([
    supabase.from("lista_precio").select("*").eq("id", id).maybeSingle(),
    supabase.from("lista_precio_item").select("*").eq("lista_id", id).order("orden"),
  ]);

  // Un error de la consulta se muestra; sólo la ausencia de la fila es un 404.
  if (errorLista) {
    return <p className="text-sm text-red-700">Error al cargar la lista: {errorLista.message}</p>;
  }
  if (!lista) notFound();
  if (errorItems) {
    return <p className="text-sm text-red-700">Error al cargar los ítems de la lista: {errorItems.message}</p>;
  }

  const datos = lista as ListaPrecio;
  const items = (itemsData ?? []) as ListaPrecioItem[];

  const { data: versionesData, error: errorVersiones } = await supabase
    .from("lista_precio")
    .select("id, version, titulo, creado_en, lista_precio_familia(nombre)")
    .eq("familia_id", datos.familia_id)
    .order("version", { ascending: false });
  if (errorVersiones) {
    return <p className="text-sm text-red-700">Error al cargar las versiones de la lista: {errorVersiones.message}</p>;
  }
  const versiones = (versionesData ?? []) as unknown as (Pick<ListaPrecio, "id" | "version" | "titulo" | "creado_en"> & {
    lista_precio_familia: { nombre: string } | null;
  })[];
  const familia = versiones[0]?.lista_precio_familia?.nombre ?? datos.nombre;
  const vigente = versiones[0];
  const esVigente = vigente?.id === datos.id;
  const nombre = nombreVersion(familia, datos.version);

  return (
    <>
      <Migas items={[{ href: "/listas-precios", texto: "Listas de precios" }, { texto: nombre }]} />
      <Encabezado
        titulo={nombre}
        descripcion={`${datos.titulo ?? "Sin título"} · Creada el ${fechaHora(datos.creado_en)}`}
        acciones={
          <div className="flex items-center gap-2">
            {esVigente ? <Pastilla tono="verde">Vigente</Pastilla> : <Pastilla>Versión anterior</Pastilla>}
            <a href={`/listas-precios/${datos.id}/pdf`} className="boton-secundario">
              PDF
            </a>
            <a href={`/listas-precios/${datos.id}/excel`} className="boton-secundario">
              Excel
            </a>
            <Link href={`/listas-precios/nueva?desde=${datos.id}`} className="boton-secundario">
              Duplicar como lista nueva
            </Link>
            <Link href={`/listas-precios/nueva?version=${datos.id}`} className="boton-primario">
              Nueva versión
            </Link>
          </div>
        }
      />

      <div className="space-y-4">
        {!esVigente && vigente && (
          <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Esta no es la versión vigente. La vigente es la{" "}
            <Link href={`/listas-precios/${vigente.id}`} className="font-medium underline">
              {nombreVersion(familia, vigente.version)}
            </Link>
            .
          </div>
        )}

        {datos.notas && (
          <Tarjeta titulo="Notas">
            <p className="whitespace-pre-line px-4 py-3 text-sm text-stone-700">{datos.notas}</p>
          </Tarjeta>
        )}

        <Tarjeta
          titulo={`${items.length} ítems`}
          descripcion="Precios sin IVA. Una versión guardada no se modifica: para cambiar precios o ítems, guardá una versión nueva."
        >
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th className="w-8">#</th>
                  <th>Código</th>
                  <th>Descripción</th>
                  <th>Presentación</th>
                  <th className="num">IVA %</th>
                  <th className="num">Precio sugerido</th>
                  <th className="num">Precio final</th>
                  <th className="num">Dif. %</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && <Vacio mensaje="La lista no tiene ítems." colSpan={8} />}
                {items.map((it, i) => {
                  const dif = diferencia(it);
                  return (
                    <tr key={it.id}>
                      <td className="text-xs text-stone-400">{i + 1}</td>
                      <td className="whitespace-nowrap text-xs text-stone-500">{it.codigo ?? "—"}</td>
                      <td>
                        <div className={`flex items-center gap-2 ${it.es_repuesto ? "pl-6" : ""}`}>
                          {it.es_repuesto && <span className="text-stone-300">↳</span>}
                          <span className={it.es_repuesto ? "text-stone-700" : "font-medium text-stone-900"}>
                            {it.descripcion}
                          </span>
                          {it.producto_id === null && <Pastilla>Manual</Pastilla>}
                        </div>
                      </td>
                      <td className="text-stone-600">{it.presentacion ?? "—"}</td>
                      <td className="num text-stone-600">{numero(it.alicuota_iva)}</td>
                      <td className="num text-stone-500">{pesos(it.precio_sugerido)}</td>
                      <td className="num font-semibold text-stone-900">{pesos(it.precio_final)}</td>
                      <td
                        className={`num ${
                          dif === null ? "text-stone-400" : dif < 0 ? "text-red-700" : "text-marca-800"
                        }`}
                      >
                        {dif === null ? "—" : `${dif > 0 ? "+" : ""}${porcentaje(dif)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>

        <Tarjeta titulo={`Versiones de ${familia}`} descripcion="De la más nueva a la más vieja.">
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Versión</th>
                  <th>Título</th>
                  <th>Creada</th>
                </tr>
              </thead>
              <tbody>
                {versiones.map((v, i) => (
                  <tr key={v.id}>
                    <td>
                      {v.id === datos.id ? (
                        <span className="font-semibold text-stone-900">v{v.version}</span>
                      ) : (
                        <Link
                          href={`/listas-precios/${v.id}`}
                          className="font-medium text-stone-900 hover:text-marca-700 hover:underline"
                        >
                          v{v.version}
                        </Link>
                      )}
                      {i === 0 && (
                        <span className="ml-2">
                          <Pastilla tono="verde">Vigente</Pastilla>
                        </span>
                      )}
                    </td>
                    <td className="text-stone-600">{v.titulo ?? "—"}</td>
                    <td className="whitespace-nowrap text-stone-600">{fechaHora(v.creado_en)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      </div>
    </>
  );
}
