import { numero } from "@/lib/formato";
import { enUnidadDeCompra } from "@/lib/stock/articulos";
import type { SaldoStock } from "@/lib/tipos";

/** El stock con su unidad y, si se compra en otra, el equivalente abajo. */
export function CantidadStock({ saldo }: { saldo: SaldoStock }) {
  const compra = enUnidadDeCompra(saldo);
  return (
    <>
      <span className={`font-medium ${saldo.stock < 0 ? "text-red-700" : "text-stone-900"}`}>
        {numero(saldo.stock)} {saldo.unidad}
      </span>
      {compra && (
        <div className="text-xs font-normal text-stone-400">
          {numero(compra.cantidad)} {compra.unidad}
        </div>
      )}
    </>
  );
}
