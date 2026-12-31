"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Tarjeta, Vacio } from "@/components/ui";
import { numero } from "@/lib/formato";
import { cantidadEditable, parsearCantidad } from "@/lib/stock/validacion";
import type { RecetaConsumo, SaldoStock } from "@/lib/tipos";
import { registrarProduccion } from "../../acciones";

/**
 * Consumo de una producción: los componentes de la receta × la cantidad, más
 * los que se agreguen. Lo que se corrige a mano queda como se escribió
 * aunque después cambie la cantidad fabricada.
 */
export function FormProduccion({
  saldos,
  recetas,
  inicio,
  hoy,
}: {
  saldos: SaldoStock[];
  recetas: RecetaConsumo[];
  inicio: string;
  hoy: string;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [productoId, setProductoId] = useState("");
  const [cantidad, setCantidad] = useState("");
  /** Lo escrito a mano, por id de artículo. */
  const [corregidos, setCorregidos] = useState<Record<string, string>>({});
  const [agregados, setAgregados] = useState<string[]>([]);

  const porId = new Map(saldos.map((s) => [s.articulo_id, s]));
  const fabricables = saldos.filter((s) => s.tipo === "producto" && s.activo);
  const producto = porId.get(productoId);
  const receta = recetas.filter((r) => r.producto_id === productoId);
  const fabricado = parsearCantidad(cantidad) ?? 0;

  const renglones = [
    ...receta.map((r) => ({ id: r.articulo_id, segunReceta: r.cantidad * fabricado as number | null })),
    ...agregados.map((id) => ({ id, segunReceta: null as number | null })),
  ].flatMap(({ id, segunReceta }) => {
    const articulo = porId.get(id);
    if (!articulo) return [];
    const usado = corregidos[id] ?? (segunReceta === null ? "" : cantidadEditable(segunReceta));
    return [{ articulo, segunReceta, usado, queda: articulo.stock - (parsearCantidad(usado) ?? 0) }];
  });
  const usados = new Set(renglones.map((r) => r.articulo.articulo_id));
  const elegibles = saldos.filter(
    (s) =>
      s.activo &&
      !usados.has(s.articulo_id) &&
      s.articulo_id !== productoId &&
      (s.tipo === "materia_prima" || s.tipo_producto === "SUBGRUPO"),
  );
  const faltantes = renglones.filter((r) => r.queda < 0);

  function elegirProducto(id: string) {
    setProductoId(id);
    setCorregidos({});
    setAgregados([]);
    setError(null);
  }

  function quitarAgregado(id: string) {
    setAgregados((antes) => antes.filter((a) => a !== id));
    setCorregidos((antes) => Object.fromEntries(Object.entries(antes).filter(([clave]) => clave !== id)));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    iniciar(async () => {
      const resultado = await registrarProduccion({
        fecha: String(datos.get("fecha") ?? ""),
        productoId,
        cantidad,
        observacion: String(datos.get("observacion") ?? ""),
        consumos: renglones.map((r) => ({
          tipo: r.articulo.tipo,
          articuloId: r.articulo.articulo_id,
          nombre: r.articulo.nombre,
          cantidad: r.usado,
        })),
      });
      if (resultado.error || !resultado.id) {
        setError(resultado.error ?? "No se pudo registrar la producción.");
        return;
      }
      router.push(`/stock/producciones/${resultado.id}`);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Tarjeta>
        <div className="grid gap-3 p-4 sm:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className="etiqueta">Qué se fabricó *</span>
            <select value={productoId} onChange={(e) => elegirProducto(e.target.value)} required className="campo">
              <option value="">Elegir…</option>
              {(
                [
                  ["Productos terminados", "TERMINADO"],
                  ["Subgrupos", "SUBGRUPO"],
                ] as const
              ).map(([titulo, tipo]) => (
                <optgroup key={tipo} label={titulo}>
                  {fabricables
                    .filter((p) => p.tipo_producto === tipo)
                    .map((p) => (
                      <option key={p.articulo_id} value={p.articulo_id}>
                        {p.codigo} — {p.nombre}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            {producto && (
              <span className="text-xs text-stone-500">
                Stock actual: {numero(producto.stock)} {producto.unidad}
              </span>
            )}
          </label>
          <label className="block">
            <span className="etiqueta">Cantidad{producto ? ` (${producto.unidad})` : ""} *</span>
            <input
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              inputMode="decimal"
              required
              placeholder="0"
              className="campo text-right"
            />
          </label>
          <label className="block">
            <span className="etiqueta">Fecha *</span>
            <input name="fecha" type="date" defaultValue={hoy} min={inicio} max={hoy} required className="campo" />
          </label>
          <label className="block sm:col-span-4">
            <span className="etiqueta">Observación</span>
            <input name="observacion" className="campo" />
          </label>
        </div>
      </Tarjeta>

      {producto && (
        <Tarjeta titulo="Consumo" descripcion="La receta ya incluye las mermas. Corregí «Usado» si se gastó otra cantidad.">
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Componente</th>
                  <th className="num">Stock hoy</th>
                  <th className="num">Según receta</th>
                  <th className="num">Usado</th>
                  <th className="num">Queda</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {renglones.length === 0 && (
                  <Vacio mensaje="Este producto no tiene receta: agregá abajo lo que se usó." colSpan={6} />
                )}
                {renglones.map(({ articulo: a, segunReceta, usado, queda }) => (
                  <tr key={a.articulo_id}>
                    <td>
                      {a.nombre}
                      <div className="font-mono text-xs text-stone-400">{a.codigo}</div>
                    </td>
                    <td className="num text-stone-500">
                      {numero(a.stock)} {a.unidad}
                    </td>
                    <td className="num text-stone-500">{segunReceta === null ? "—" : numero(segunReceta, 4)}</td>
                    <td className="num">
                      <input
                        value={usado}
                        onChange={(e) => setCorregidos((antes) => ({ ...antes, [a.articulo_id]: e.target.value }))}
                        inputMode="decimal"
                        aria-label={`Cantidad usada de ${a.nombre}`}
                        className="campo mt-0 ml-auto max-w-28 text-right"
                      />
                    </td>
                    <td className={`num ${queda < 0 ? "font-medium text-red-700" : ""}`}>
                      {numero(queda)} {a.unidad}
                    </td>
                    <td className="text-right">
                      {segunReceta === null && (
                        <button
                          type="button"
                          onClick={() => quitarAgregado(a.articulo_id)}
                          className="text-xs text-red-700 hover:underline"
                        >
                          Quitar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-stone-200 p-4">
            <select
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id) setAgregados((antes) => [...antes, id]);
              }}
              aria-label="Agregar un componente"
              className="campo mt-0 max-w-sm"
            >
              <option value="">+ Agregar otro componente…</option>
              {elegibles.map((s) => (
                <option key={s.articulo_id} value={s.articulo_id}>
                  {s.codigo} — {s.nombre}
                </option>
              ))}
            </select>
          </div>
        </Tarjeta>
      )}

      {faltantes.length > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          No alcanza el stock de {faltantes.map((r) => r.articulo.nombre).join(", ")}. Se puede registrar igual y queda en
          negativo.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <button type="submit" disabled={pendiente || !producto} className="boton-primario">
        {pendiente ? "Guardando…" : "Registrar producción"}
      </button>
    </form>
  );
}
