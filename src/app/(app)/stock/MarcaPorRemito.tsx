"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { marcarPorRemito } from "./acciones";

/**
 * En una factura con renglones sin remito: avisa que mueve stock y deja
 * marcar que la mercadería va por un remito sin vincular, para no contarla
 * dos veces.
 */
export function MarcaPorRemito({
  documento,
  id,
  porRemito,
}: {
  documento: "compra" | "venta";
  id: string;
  porRemito: boolean;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const verbo = documento === "compra" ? "entra" : "sale";

  return (
    <div className="tarjeta mb-4 px-4 py-3 text-sm">
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={porRemito}
          disabled={pendiente}
          onChange={(e) => {
            const marcada = e.target.checked;
            iniciar(async () => {
              const resultado = await marcarPorRemito(documento, id, marcada);
              setError(resultado.error ?? null);
              if (!resultado.error) router.refresh();
            });
          }}
          className="mt-0.5"
        />
        <span>
          <span className="font-medium text-stone-900">La mercadería {verbo} por remito</span>
          <span className="block text-xs text-stone-500">
            {porRemito
              ? "Esta factura no mueve stock."
              : `Los renglones sin remito mueven stock con esta factura. Marcala si también hay un remito cargado, para no contarlos dos veces.`}
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
