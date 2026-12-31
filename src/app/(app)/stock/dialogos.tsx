"use client";

import { LARGO_MAXIMO_MOTIVO } from "@/lib/cobranzas/anulacion";
import { cantidadEditable } from "@/lib/stock/validacion";
import type { TipoArticuloStock } from "@/lib/tipos";
import { anularRegistro, guardarInicio, guardarMinimo, registrarAjusteStock } from "./acciones";
import { DialogoStock } from "./DialogoStock";

/** Elige (o cambia, si todavía no hay registros) desde cuándo se lleva stock. */
export function FechaInicio({ inicio, hoy }: { inicio: string | null; hoy: string }) {
  return (
    <DialogoStock
      boton={inicio ? "Cambiar" : "Empezar a llevar stock"}
      claseBoton={inicio ? "text-xs text-marca-700 hover:underline" : "boton-primario"}
      titulo="Fecha de inicio del stock"
      confirmar="Guardar"
      accion={guardarInicio}
    >
      <p className="text-xs text-stone-500">
        Los remitos y las facturas con fecha anterior no cuentan. Se puede cambiar hasta que registres el primer conteo,
        ajuste o producción.
      </p>
      <label className="block">
        <span className="etiqueta">Desde *</span>
        <input name="fecha" type="date" defaultValue={inicio ?? hoy} required className="campo" />
      </label>
    </DialogoStock>
  );
}

export function RegistrarAjusteStock({
  tipo,
  articuloId,
  unidad,
  hoy,
}: {
  tipo: TipoArticuloStock;
  articuloId: string;
  unidad: string;
  hoy: string;
}) {
  return (
    <DialogoStock
      boton="+ Registrar ajuste"
      claseBoton="boton-primario"
      titulo="Registrar ajuste"
      confirmar="Registrar ajuste"
      accion={(datos) => registrarAjusteStock(tipo, articuloId, datos)}
    >
      <p className="text-xs text-stone-500">
        Para roturas, devoluciones o consumos sueltos. Un ajuste no se edita: si está mal, se anula y se carga otro.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="etiqueta">Fecha *</span>
          <input name="fecha" type="date" defaultValue={hoy} max={hoy} required className="campo" />
        </label>
        <label className="block">
          <span className="etiqueta">Tipo *</span>
          <select name="sentido" defaultValue="salida" className="campo">
            <option value="entrada">Entrada</option>
            <option value="salida">Salida</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className="etiqueta">Cantidad ({unidad}) *</span>
        <input name="cantidad" inputMode="decimal" required placeholder="0" className="campo text-right" />
      </label>
      <label className="block">
        <span className="etiqueta">Concepto *</span>
        <input name="concepto" required placeholder="Por ejemplo: Rotura" className="campo" />
      </label>
      <label className="block">
        <span className="etiqueta">Observación</span>
        <textarea name="observacion" rows={2} className="campo" />
      </label>
    </DialogoStock>
  );
}

export function StockMinimo({
  tipo,
  articuloId,
  unidad,
  minimo,
}: {
  tipo: TipoArticuloStock;
  articuloId: string;
  unidad: string;
  minimo: number | null;
}) {
  return (
    <DialogoStock
      boton={minimo === null ? "Definir" : "Cambiar"}
      claseBoton="text-xs text-marca-700 hover:underline"
      titulo="Stock mínimo"
      confirmar="Guardar"
      accion={(datos) => guardarMinimo(tipo, articuloId, datos)}
    >
      <p className="text-xs text-stone-500">Por debajo de esta cantidad, el artículo se marca en Stock. Vacío: sin aviso.</p>
      <label className="block">
        <span className="etiqueta">Mínimo ({unidad})</span>
        <input
          key={minimo}
          name="minimo"
          inputMode="decimal"
          defaultValue={minimo === null ? "" : cantidadEditable(minimo)}
          className="campo text-right"
        />
      </label>
    </DialogoStock>
  );
}

export function AnularRegistro({
  registro,
  id,
  descripcion,
  enTabla = false,
}: {
  registro: "ajuste" | "produccion";
  id: string;
  descripcion: string;
  enTabla?: boolean;
}) {
  const efecto =
    registro === "ajuste"
      ? "El ajuste deja de contar en el stock."
      : "Lo consumido vuelve al stock y lo fabricado se descuenta.";
  return (
    <DialogoStock
      boton="Anular"
      claseBoton={enTabla ? "text-xs text-red-700 hover:underline" : "boton-peligro"}
      titulo={`Anular «${descripcion}»`}
      confirmar="Anular"
      peligro
      accion={(datos) => anularRegistro(registro, id, String(datos.get("motivo") ?? ""))}
    >
      <p className="text-sm text-stone-600">{efecto} Queda registrado con el motivo y no se puede deshacer.</p>
      <label className="block">
        <span className="etiqueta">Motivo *</span>
        <textarea
          name="motivo"
          rows={3}
          maxLength={LARGO_MAXIMO_MOTIVO}
          required
          className="campo"
          placeholder="Por ejemplo: cantidad mal cargada"
        />
      </label>
    </DialogoStock>
  );
}
