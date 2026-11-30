import { describe, expect, it } from "vitest";
import { agruparPorFamilia, nombreVersion } from "./versiones";

type Lista = { id: string; familia_id: string; version: number; creado_en: string };

const lista = (id: string, familia_id: string, version: number, creado_en: string): Lista => ({
  id,
  familia_id,
  version,
  creado_en,
});

describe("nombreVersion", () => {
  it("adds the version number to the family name", () => {
    expect(nombreVersion("Mayorista", 3)).toBe("Mayorista v3");
  });
});

describe("agruparPorFamilia", () => {
  it("returns one group per family with the highest version as current", () => {
    const grupos = agruparPorFamilia([
      lista("m1", "may", 1, "2026-11-01T00:00:00Z"),
      lista("m3", "may", 3, "2026-11-20T00:00:00Z"),
      lista("m2", "may", 2, "2026-11-10T00:00:00Z"),
      lista("n1", "min", 1, "2026-11-15T00:00:00Z"),
    ]);

    expect(grupos.map((g) => g.vigente.id)).toEqual(["m3", "n1"]);
    expect(grupos[0].versiones.map((v) => v.id)).toEqual(["m3", "m2", "m1"]);
    expect(grupos[1].versiones.map((v) => v.id)).toEqual(["n1"]);
  });

  it("orders families by the creation date of their current version, newest first", () => {
    const grupos = agruparPorFamilia([
      lista("a1", "a", 1, "2026-11-01T00:00:00Z"),
      lista("b1", "b", 1, "2026-11-05T00:00:00Z"),
      lista("a2", "a", 2, "2026-11-10T00:00:00Z"),
    ]);

    expect(grupos.map((g) => g.vigente.id)).toEqual(["a2", "b1"]);
  });

  it("returns no groups for no lists", () => {
    expect(agruparPorFamilia([])).toEqual([]);
  });
});
