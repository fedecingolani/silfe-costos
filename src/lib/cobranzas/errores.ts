/**
 * Mensajes legibles de los errores de la base de cobranzas (SQLSTATE CB0xx,
 * ver 20261026000001_cobranzas.sql y
 * 20261028000001_cobranzas_cartera.sql; CB023 y CB024, en
 * 20261228000001_aplicar_saldo_a_favor_cliente.sql) y de la cuenta de fondos de sus
 * medios (FN0xx, ver 20261111000003_finanzas_recibos.sql; FN011, caja en negativo al anular, ver
 * 20261112000005_finanzas_caja_sin_negativo.sql). Los mensajes de la base ya están en
 * castellano y dicen el detalle (importes, comprobante): para esos se
 * muestra el de la base. Los demás tienen un texto propio.
 */

const PROPIOS: Record<string, string> = {
  CB001: "El recibo ya no es un borrador: no se puede modificar. Recargá la página.",
  CB002: "El recibo cambió de estado. Recargá la página.",
  CB013: "No se encontró el recibo. Puede que lo hayan borrado.",
  CB014: "No se pudo asignar el número del recibo. Volvé a intentar.",
  CB021: "No se encontró el cheque. Recargá la página.",
  FN004: "La caja o cuenta bancaria elegida está inactiva: elegí otra.",
  FN008: "El efectivo va a una caja y la transferencia a una cuenta bancaria: revisá la cuenta de cada medio.",
  FN009: "Los cheques, e-cheq y retenciones no llevan cuenta: no mueven fondos al cobrarlos.",
  "23503": "El cliente o el comprobante ya no existen. Recargá la página.",
  "23514": "Hay un dato inválido en los medios de pago: revisá importes, cheques y retenciones.",
};

/** Los que se muestran con el mensaje de la base (dice el importe o el comprobante). */
const CON_MENSAJE_DE_LA_BASE = new Set([
  "CB003",
  "CB004",
  "CB005",
  "CB006",
  "CB007",
  "CB008",
  "CB009",
  "CB010",
  "CB012",
  "CB015",
  "CB016",
  "CB017",
  "CB018",
  "CB019",
  "CB020",
  "CB022",
  "CB023",
  "CB024",
  "FN007",
  "FN011",
]);

export function mensajeErrorCobranza(error: { code?: string; message: string }, contexto = "guardar el recibo"): string {
  const code = error.code ?? "";
  // FK del banco del cheque a la lista de bancos (20261114000004_bancos_referencias.sql).
  if (code === "23503" && error.message.includes('"cheque_banco_fkey"')) {
    return "El banco de un cheque no está en la lista de bancos: elegilo de la lista.";
  }
  if (CON_MENSAJE_DE_LA_BASE.has(code)) return error.message;
  return PROPIOS[code] ?? `No se pudo ${contexto}: ${error.message}`;
}

/**
 * Errores de un cambio de estado de un cheque. Los de la cuenta de depósito
 * (FN004, FN007, FN008 y FN009, ver 20261112000002_finanzas_cheques.sql)
 * se muestran con el mensaje de la base, que habla del depósito; los demás,
 * como los de cobranzas.
 */
export function mensajeErrorCheque(error: { code?: string; message: string }, contexto: string): string {
  const code = error.code ?? "";
  if (code === "FN004" || code === "FN007" || code === "FN008" || code === "FN009") return error.message;
  if (code === "23503") return "La cuenta bancaria ya no existe. Recargá la página.";
  return mensajeErrorCobranza(error, contexto);
}
