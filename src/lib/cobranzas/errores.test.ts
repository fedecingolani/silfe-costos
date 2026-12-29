import { describe, expect, it } from "vitest";
import { mensajeErrorCheque, mensajeErrorCobranza } from "./errores";

describe("mensajeErrorCobranza", () => {
  it("banco del cheque que no está en la lista (cheque_banco_fkey)", () => {
    expect(
      mensajeErrorCobranza({
        code: "23503",
        message: 'insert or update on table "cheque" violates foreign key constraint "cheque_banco_fkey"',
      }),
    ).toBe("El banco de un cheque no está en la lista de bancos: elegilo de la lista.");
  });

  it("caja en negativo (FN011): muestra el mensaje de la base, que nombra la caja, el saldo y la fecha", () => {
    const mensaje = 'La caja "Caja chica" quedaría en $ -150,00 el 11/11/2026.';
    expect(mensajeErrorCobranza({ code: "FN011", message: mensaje }, "anular el recibo")).toBe(mensaje);
  });

  it("sin saldo a favor (CB023) y débito cancelado (CB024): muestra el mensaje de la base", () => {
    const sinSaldo = "El cliente no tiene saldo a favor para aplicar.";
    const cancelado = "El comprobante ya no tiene saldo pendiente.";
    expect(mensajeErrorCobranza({ code: "CB023", message: sinSaldo }, "aplicar el saldo a favor")).toBe(sinSaldo);
    expect(mensajeErrorCobranza({ code: "CB024", message: cancelado }, "aplicar el saldo a favor")).toBe(cancelado);
  });

  it("un error desconocido dice qué se intentaba", () => {
    expect(mensajeErrorCobranza({ code: "XX000", message: "se cayó" }, "anular el recibo")).toBe(
      "No se pudo anular el recibo: se cayó",
    );
  });
});

describe("mensajeErrorCheque", () => {
  it("caja en negativo (FN011) llega con el mensaje de la base", () => {
    const mensaje = 'La caja "Caja chica" quedaría en $ -150,00 el 11/11/2026.';
    expect(mensajeErrorCheque({ code: "FN011", message: mensaje }, "cambiar el estado del cheque")).toBe(mensaje);
  });
});
