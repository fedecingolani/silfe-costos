"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Tarjeta, Vacio } from "@/components/ui";
import { numero } from "@/lib/formato";
import {
  enUnidadDeCompra,
  filtrarSaldos,
  GRUPOS_STOCK,
  NOMBRES_GRUPO_STOCK,
  type GrupoStock,
} from "@/lib/stock/articulos";
import { cantidadEditable, parsearCantidad } from "@/lib/stock/validacion";
import type { SaldoStock } from "@/lib/tipos";
import { CantidadStock } from "../CantidadStock";
import { registrarConteo } from "../acciones";

type Contado = { cantidad: string; enCompra: boolean };
const SIN_CONTAR: Contado = { cantidad: "", enCompra: false };

/** Lo contado en la unidad de stock. Lo que no es un número va tal cual: la validación lo nombra. */
function aUnidadDeStock(contado: Contado, factor: number | null): string {
  const n = parsearCantidad(contado.cantidad);
  if (!contado.enCompra || !factor || n === null) return contado.cantidad;
  return cantidadEditable(n * factor);
}

export function FormConteo({ articulos, inicio, hoy }: { articulos: SaldoStock[]; inicio: string; hoy: string }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [grupo, setGrupo] = useState<GrupoStock | null>(null);
  const [contados, setContados] = useState<Record<string, Contado>>({});

  const visibles = filtrarSaldos(articulos, { q: q.trim(), grupo, soloAvisos: false });
  const cargados = articulos.filter((a) => contados[a.articulo_id]?.cantidad.trim());

  function cambiar(id: string, cambio: Partial<Contado>) {
    setContados((antes) => ({ ...antes, [id]: { ...(antes[id] ?? SIN_CONTAR), ...cambio } }));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    iniciar(async () => {
      const resultado = await registrarConteo({
        fecha: String(datos.get("fecha") ?? ""),
        concepto: String(datos.get("concepto") ?? ""),
        observacion: String(datos.get("observacion") ?? ""),
        renglones: cargados.map((a) => ({
          tipo: a.tipo,
          articuloId: a.articulo_id,
          nombre: a.nombre,
          cantidad: aUnidadDeStock(contados[a.articulo_id], a.factor_conversion),
        })),
      });
      if (resultado.error) {
        setError(resultado.error);
        return;
      }
      router.push("/stock");
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Tarjeta>
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          <label className="block">
            <span className="etiqueta">Fecha del conteo *</span>
            <input name="fecha" type="date" defaultValue={hoy} min={inicio} max={hoy} required className="campo" />
            <span className="text-xs text-stone-500">Se compara con el stock al final de ese día.</span>
          </label>
          <label className="block">
            <span className="etiqueta">Concepto *</span>
            <input name="concepto" defaultValue="Conteo" required className="campo" />
          </label>
          <label className="block">
            <span className="etiqueta">Observación</span>
            <input name="observacion" className="campo" />
          </label>
        </div>
      </Tarjeta>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          placeholder="Buscar por nombre, código o categoría…"
          aria-label="Buscar"
          className="campo mt-0 max-w-xs"
        />
        <select
          value={grupo ?? ""}
          onChange={(e) => setGrupo(GRUPOS_STOCK.find((g) => g === e.target.value) ?? null)}
          aria-label="Tipo de artículo"
          className="campo mt-0 max-w-52"
        >
          <option value="">Todos</option>
          {GRUPOS_STOCK.map((g) => (
            <option key={g} value={g}>
              {NOMBRES_GRUPO_STOCK[g]}
            </option>
          ))}
        </select>
      </div>

      <Tarjeta>
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Código</th>
                <th>Artículo</th>
                <th className="num">Stock hoy</th>
                <th className="num">Contado</th>
                <th>Unidad</th>
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 && <Vacio mensaje="No hay artículos para mostrar." colSpan={5} />}
              {visibles.map((a) => {
                const contado = contados[a.articulo_id] ?? SIN_CONTAR;
                const n = parsearCantidad(contado.cantidad);
                return (
                  <tr key={a.articulo_id}>
                    <td className="font-mono text-xs text-stone-500">{a.codigo}</td>
                    <td>{a.nombre}</td>
                    <td className="num">
                      <CantidadStock saldo={a} />
                    </td>
                    <td className="num">
                      <input
                        value={contado.cantidad}
                        onChange={(e) => cambiar(a.articulo_id, { cantidad: e.target.value })}
                        inputMode="decimal"
                        aria-label={`Cantidad contada de ${a.nombre}`}
                        className="campo mt-0 ml-auto max-w-28 text-right"
                      />
                      {contado.enCompra && n !== null && a.factor_conversion !== null && (
                        <div className="text-xs text-stone-400">
                          = {numero(n * a.factor_conversion)} {a.unidad}
                        </div>
                      )}
                    </td>
                    <td>
                      {enUnidadDeCompra(a) ? (
                        <select
                          value={contado.enCompra ? "compra" : "uso"}
                          onChange={(e) => cambiar(a.articulo_id, { enCompra: e.target.value === "compra" })}
                          aria-label={`Unidad del conteo de ${a.nombre}`}
                          className="campo mt-0 max-w-24"
                        >
                          <option value="uso">{a.unidad}</option>
                          <option value="compra">{a.unidad_compra}</option>
                        </select>
                      ) : (
                        <span className="text-stone-500">{a.unidad}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente || cargados.length === 0} className="boton-primario">
          {pendiente ? "Guardando…" : "Registrar conteo"}
        </button>
        <span className="text-sm text-stone-500">
          {cargados.length} {cargados.length === 1 ? "artículo contado" : "artículos contados"}
        </span>
      </div>
    </form>
  );
}
