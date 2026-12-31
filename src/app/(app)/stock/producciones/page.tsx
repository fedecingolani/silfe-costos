import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Encabezado, Pastilla, Tarjeta, Vacio } from "@/components/ui";
import { fecha, numero } from "@/lib/formato";
import { cargarProducciones, LIMITE_PRODUCCIONES } from "../datos";

export const dynamic = "force-dynamic";

export default async function ProduccionesPage() {
  const supabase = await createClient();
  const producciones = await cargarProducciones(supabase);
  if (typeof producciones === "string") return <p className="text-sm text-red-700">{producciones}</p>;

  return (
    <>
      <Encabezado
        titulo="Registro de producción"
        descripcion="Lo que se fabricó: descuenta los materiales y subgrupos usados y suma lo producido al stock."
        acciones={
          <Link href="/stock/producciones/nueva" className="boton-primario">
            + Registrar producción
          </Link>
        }
      />
      <Tarjeta
        titulo="Producciones"
        descripcion={
          producciones.length >= LIMITE_PRODUCCIONES ? `Se muestran las ${LIMITE_PRODUCCIONES} más recientes.` : undefined
        }
      >
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>N°</th>
                <th>Fecha</th>
                <th>Producto</th>
                <th className="num">Cantidad</th>
                <th>Observación</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {producciones.length === 0 && <Vacio mensaje="Todavía no se registró ninguna producción." colSpan={6} />}
              {producciones.map((p) => (
                <tr key={p.id}>
                  <td className="tabular-nums">
                    <Link href={`/stock/producciones/${p.id}`} className="font-medium text-marca-700 hover:underline">
                      {p.numero}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">{fecha(p.fecha)}</td>
                  <td>
                    {p.producto.nombre}
                    <div className="font-mono text-xs text-stone-400">{p.producto.codigo}</div>
                  </td>
                  <td className="num">
                    {numero(p.cantidad, 4)} {p.producto.unidad?.codigo ?? "u"}
                  </td>
                  <td className="text-stone-500">{p.observacion ?? "—"}</td>
                  <td>
                    {p.estado === "vigente" ? <Pastilla tono="verde">Vigente</Pastilla> : <Pastilla>Anulada</Pastilla>}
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
