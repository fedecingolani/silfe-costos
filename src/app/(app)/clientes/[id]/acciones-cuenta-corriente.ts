"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { textoPesos } from "@/lib/cobranzas/dinero";
import { mensajeErrorCobranza } from "@/lib/cobranzas/errores";

// Como en cobranzas: las acciones devuelven el mensaje en lugar de lanzarlo.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Aplica el saldo a favor del cliente (recibos y notas de crédito con algo
 * sin imputar) a un débito pendiente, del crédito más viejo al más nuevo
 * (aplicar_saldo_a_favor_cliente).
 */
export async function aplicarSaldoAFavor(
  clienteId: string,
  comprobanteId: string,
): Promise<{ error?: string; ok?: string }> {
  if (!UUID.test(clienteId) || !UUID.test(comprobanteId)) return { error: "Comprobante inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("aplicar_saldo_a_favor_cliente", { p_comprobante_id: comprobanteId });
  if (error) return { error: mensajeErrorCobranza(error, "aplicar el saldo a favor") };
  revalidatePath(`/clientes/${clienteId}`);
  revalidatePath("/cuentas-corrientes");
  revalidatePath("/cobranzas", "layout");
  revalidatePath("/comprobantes");
  revalidatePath(`/comprobantes/${comprobanteId}`);
  return { ok: `Se aplicaron ${textoPesos(Number(data))} del saldo a favor.` };
}
