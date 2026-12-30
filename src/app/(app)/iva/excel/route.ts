import { generarExcelIva } from "@/lib/iva/excel";
import { leerPeriodo, mesActualArgentina } from "@/lib/iva/iva";
import { respuestaArchivo } from "@/lib/listas-precios/cargar-descarga";
import { cargarIva } from "../datos";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const parametros = Object.fromEntries(new URL(request.url).searchParams);
  const periodo = leerPeriodo(parametros, mesActualArgentina());
  const { ventas, compras, retenciones, error } = await cargarIva(periodo);
  if (error) return new Response(`Error al cargar el IVA: ${error}`, { status: 500 });

  const meses = periodo.desde === periodo.hasta ? periodo.desde : `${periodo.desde} a ${periodo.hasta}`;
  return respuestaArchivo(
    generarExcelIva(periodo, ventas, compras, retenciones),
    `IVA ${meses}`,
    "xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}
