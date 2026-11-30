import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Tarjeta, Vacio } from "@/components/ui";
import { fechaHora } from "@/lib/formato";
import type { ListaPrecio } from "@/lib/tipos";
import { agruparPorFamilia, nombreVersion } from "@/lib/listas-precios/versiones";

export const dynamic = "force-dynamic";

type ListaConCantidad = ListaPrecio & {
  lista_precio_item: { count: number }[];
  lista_precio_familia: { nombre: string } | null;
};

export default async function ListasPreciosPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lista_precio")
    .select("*, lista_precio_item(count), lista_precio_familia(nombre)")
    .order("creado_en", { ascending: false });

  if (error) {
    return <p className="text-sm text-red-700">Error al cargar las listas de precios: {error.message}</p>;
  }

  // Una fila por lista: su versión vigente. Las anteriores se ven en el detalle.
  const familias = agruparPorFamilia((data ?? []) as unknown as ListaConCantidad[]);

  return (
    <>
      <Encabezado
        titulo="Listas de precios"
        descripcion="Versión vigente de cada lista, de la más nueva a la más vieja. Una versión guardada no se modifica: para cambiar precios o ítems, se guarda una versión nueva desde el detalle."
        acciones={
          <Link href="/listas-precios/nueva" className="boton-primario">
            + Nueva lista
          </Link>
        }
      />

      <Tarjeta titulo={`${familias.length} listas`}>
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Actualizada</th>
                <th>Nombre</th>
                <th>Título</th>
                <th className="num">Ítems</th>
                <th className="num">Versiones</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {familias.length === 0 && <Vacio mensaje="Todavía no guardaste listas de precios." colSpan={6} />}
              {familias.map(({ vigente: l, versiones }) => (
                <tr key={l.familia_id}>
                  <td className="whitespace-nowrap text-stone-600">{fechaHora(l.creado_en)}</td>
                  <td>
                    <Link
                      href={`/listas-precios/${l.id}`}
                      className="font-medium text-stone-900 hover:text-marca-700 hover:underline"
                    >
                      {nombreVersion(l.lista_precio_familia?.nombre ?? l.nombre, l.version)}
                    </Link>
                  </td>
                  <td className="text-stone-600">{l.titulo ?? "—"}</td>
                  <td className="num">{l.lista_precio_item[0]?.count ?? 0}</td>
                  <td className="num text-stone-600">{versiones.length}</td>
                  <td className="whitespace-nowrap text-right">
                    <div className="inline-flex gap-1">
                      <a href={`/listas-precios/${l.id}/pdf`} className="boton-secundario px-2 py-1 text-xs">
                        PDF
                      </a>
                      <a href={`/listas-precios/${l.id}/excel`} className="boton-secundario px-2 py-1 text-xs">
                        Excel
                      </a>
                      <Link href={`/listas-precios/${l.id}`} className="boton-secundario px-2 py-1 text-xs">
                        Ver
                      </Link>
                    </div>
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
