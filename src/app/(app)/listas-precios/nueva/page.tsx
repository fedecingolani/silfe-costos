import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Migas } from "@/components/ui";
import type { ListaPrecio, ListaPrecioBase, ListaPrecioItem } from "@/lib/tipos";
import { filasDeDuplicado, type BaseActual } from "@/lib/listas-precios/duplicar";
import { esUuid } from "@/lib/listas-precios/uuid";
import { nombreVersion } from "@/lib/listas-precios/versiones";
import { EditorLista, type DatosIniciales, type FilaEditor } from "./EditorLista";

export const dynamic = "force-dynamic";

/** Título por defecto con el mes y el año actuales: "LISTA DE PRECIOS OCTUBRE 2026". */
function tituloDelMes() {
  const mesAnio = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date());
  return `LISTA DE PRECIOS ${mesAnio.replace(/\s+de\s+/i, " ")}`.toUpperCase();
}

function textoPrecio(valor: number | null) {
  return valor === null ? "" : String(valor);
}

export default async function NuevaListaPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string; version?: string }>;
}) {
  // ?version=<id>: versión siguiente de la familia de esa lista, partiendo de sus ítems.
  // ?desde=<id>: lista nueva (otra familia) partiendo de los ítems de esa lista.
  const { desde, version } = await searchParams;
  const origenId = version ?? desde;
  const esVersion = version !== undefined;
  const supabase = await createClient();

  let iniciales: DatosIniciales;
  let origen: ListaPrecio | null = null;
  let siguiente: { nombre: string; version: number } | null = null;

  if (origenId !== undefined) {
    if (!esUuid(origenId)) notFound();
    const [
      { data: lista, error: errorLista },
      { data: itemsData, error: errorItems },
      { data: baseData, error: errorBase },
    ] = await Promise.all([
      supabase.from("lista_precio").select("*").eq("id", origenId).maybeSingle(),
      supabase.from("lista_precio_item").select("*").eq("lista_id", origenId).order("orden"),
      supabase.from("v_lista_precio_base").select("producto_id, precio_sugerido, costos_incompletos"),
    ]);
    // Un error de la consulta se muestra; sólo la ausencia de la fila es un 404.
    if (errorLista) {
      return <p className="text-sm text-red-700">Error al cargar la lista: {errorLista.message}</p>;
    }
    if (!lista) notFound();
    if (errorItems) {
      return <p className="text-sm text-red-700">Error al cargar los ítems de la lista: {errorItems.message}</p>;
    }
    if (errorBase) {
      return <p className="text-sm text-red-700">Error al cargar los precios actuales: {errorBase.message}</p>;
    }
    // La vigente da el nombre actual de la familia y el número de la versión siguiente.
    const { data: vigente, error: errorVigente } = await supabase
      .from("v_lista_precio_vigente")
      .select("nombre, version")
      .eq("familia_id", (lista as ListaPrecio).familia_id)
      .maybeSingle();
    if (errorVigente || !vigente) {
      return (
        <p className="text-sm text-red-700">
          Error al cargar la versión vigente de la lista: {errorVigente?.message ?? "no se encontró"}
        </p>
      );
    }
    origen = { ...(lista as ListaPrecio), nombre: vigente.nombre as string };
    if (esVersion) siguiente = { nombre: origen.nombre, version: Number(vigente.version) + 1 };
    iniciales = {
      familiaId: esVersion ? origen.familia_id : null,
      nombre: siguiente ? nombreVersion(siguiente.nombre, siguiente.version) : `Copia de ${origen.nombre}`,
      titulo: origen.titulo ?? "",
      notas: origen.notas ?? "",
      // Conserva descripción, orden y precio final; el sugerido y los costos
      // incompletos son los actuales de cada producto.
      filas: filasDeDuplicado((itemsData ?? []) as ListaPrecioItem[], (baseData ?? []) as BaseActual[]),
    };
  } else {
    const { data, error } = await supabase.from("v_lista_precio_base").select("*").order("orden");
    if (error) {
      return <p className="text-sm text-red-700">Error al cargar los productos: {error.message}</p>;
    }
    const base = (data ?? []) as ListaPrecioBase[];
    iniciales = {
      familiaId: null,
      nombre: "",
      titulo: tituloDelMes(),
      notas: "",
      filas: base.map(
        (b): FilaEditor => ({
          // Un subgrupo puede repetirse debajo de varios productos: la clave lleva el orden.
          clave: `${b.orden}-${b.producto_id}`,
          es_repuesto: b.es_repuesto,
          producto_id: b.producto_id,
          codigo: b.codigo,
          descripcion: b.descripcion,
          presentacion: b.presentacion ?? "",
          alicuota_iva: String(b.alicuota_iva),
          precio_sugerido: b.precio_sugerido,
          // Con costos incompletos el sugerido no es confiable: se exige un precio manual.
          precio_final: b.costos_incompletos ? "" : textoPrecio(b.precio_redondeado),
          costos_incompletos: b.costos_incompletos,
        }),
      ),
    };
  }

  return (
    <>
      <Migas
        items={[
          { href: "/listas-precios", texto: "Listas de precios" },
          ...(origen
            ? [{ href: `/listas-precios/${origen.id}`, texto: nombreVersion(origen.nombre, origen.version) }]
            : []),
          { texto: siguiente ? "Nueva versión" : origen ? "Duplicar" : "Nueva lista" },
        ]}
      />
      <Encabezado
        titulo={
          siguiente
            ? `Nueva versión: ${nombreVersion(siguiente.nombre, siguiente.version)}`
            : origen
              ? `Duplicar: ${nombreVersion(origen.nombre, origen.version)}`
              : "Nueva lista de precios"
        }
        descripcion={
          siguiente
            ? `Precargada con los ítems y precios finales de la v${origen?.version}, y el precio sugerido actual de cada producto. Cambiá precios, quitá o agregá ítems y guardala como la v${siguiente.version}: pasa a ser la vigente, y los documentos que usaron versiones anteriores no cambian.`
            : origen
              ? "Lista precargada con los ítems y precios finales de la lista original, y el precio sugerido actual de cada producto. Ajustá lo que haga falta y guardala como una lista nueva, con otro nombre."
              : "Lista precargada con todos los productos activos y sus repuestos. Ajustá precios, agregá ítems manuales, quitá o reordená lo que haga falta."
        }
      />
      <EditorLista iniciales={iniciales} />
    </>
  );
}
