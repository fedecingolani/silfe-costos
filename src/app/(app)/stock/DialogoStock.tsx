"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ResultadoStock } from "./acciones";

/** Botón que abre un formulario en un diálogo, con su error y su estado de guardado. */
export function DialogoStock({
  boton,
  claseBoton = "boton-secundario",
  titulo,
  confirmar,
  peligro = false,
  accion,
  children,
}: {
  boton: string;
  claseBoton?: string;
  titulo: string;
  confirmar: string;
  peligro?: boolean;
  accion: (datos: FormData) => Promise<ResultadoStock>;
  children: ReactNode;
}) {
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function abrir() {
    setError(null);
    formulario.current?.reset();
    dialogo.current?.showModal();
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    iniciar(async () => {
      const resultado = await accion(datos);
      if (resultado.error) {
        setError(resultado.error);
        return;
      }
      dialogo.current?.close();
      router.refresh();
    });
  }

  return (
    <>
      <button type="button" onClick={abrir} className={claseBoton}>
        {boton}
      </button>
      <dialog
        ref={dialogo}
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
        className="m-auto rounded-xl border border-stone-200 p-0 shadow-xl backdrop:bg-stone-900/40"
      >
        <form
          ref={formulario}
          onSubmit={onSubmit}
          noValidate
          className="w-[min(32rem,90vw)] space-y-3 whitespace-normal p-5 text-left"
        >
          <h2 className="text-sm font-semibold text-stone-900">{titulo}</h2>
          {children}
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => dialogo.current?.close()}
              disabled={pendiente}
              className="boton-secundario flex-1"
            >
              Cancelar
            </button>
            <button type="submit" disabled={pendiente} className={`${peligro ? "boton-peligro" : "boton-primario"} flex-1`}>
              {pendiente ? "Guardando…" : confirmar}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
