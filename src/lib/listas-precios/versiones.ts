/** Nombre de una versión para mostrar: "Mayorista v3". */
export function nombreVersion(nombre: string, version: number): string {
  return `${nombre} v${version}`;
}

type ConVersion = { familia_id: string; version: number; creado_en: string };

export type Familia<T extends ConVersion> = {
  /** Versión de mayor número: la que se usa en los documentos nuevos. */
  vigente: T;
  /** Todas las versiones de la familia, de la más nueva a la más vieja. */
  versiones: T[];
};

/**
 * Agrupa las versiones por familia. Las familias quedan ordenadas por la
 * fecha de su versión vigente, de la más nueva a la más vieja.
 */
export function agruparPorFamilia<T extends ConVersion>(listas: readonly T[]): Familia<T>[] {
  const porFamilia = new Map<string, T[]>();
  for (const lista of listas) {
    const versiones = porFamilia.get(lista.familia_id);
    if (versiones) versiones.push(lista);
    else porFamilia.set(lista.familia_id, [lista]);
  }

  return [...porFamilia.values()]
    .map((versiones) => {
      const ordenadas = [...versiones].sort((a, b) => b.version - a.version);
      return { vigente: ordenadas[0], versiones: ordenadas };
    })
    .sort((a, b) => b.vigente.creado_en.localeCompare(a.vigente.creado_en));
}
