export type CoveragePackage = { creditsRemaining: number; expiresAt: Date };
export type CoverageReservation = { id: string; startAt: Date };

// Ditribui os creidtos pelas reservas em ordem de data. Cada reserva usa o pacote válido
// NA DATA dela que vence primeiro - assim nenhum crédito vence sem uso
export function coveredIds(
  packages: CoveragePackage[],
  reservations: CoverageReservation[],
) {
  const pool = packages
    .map((p) => ({ left: p.creditsRemaining, expiresAt: p.expiresAt }))
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());

  const covered = new Set<string>();
  const byDate = [...reservations].sort(
    (a, b) => a.startAt.getTime() - b.startAt.getTime(),
  );

  for (const r of byDate) {
    const pkg = pool.find((p) => p.left > 0 && p.expiresAt >= r.startAt);
    if (pkg) {
      pkg.left--;
      covered.add(r.id);
    }
  }
  return covered;
}

// Quais reservas, se canceladas, pagam uma aula nova em startAt sem descobrir nenhuma outra.
// Vazio = trocar não resolve (sem crédito, ou o pacote não vale na data nova)
export function releasableIds(
  packages: CoveragePackage[],
  reservations: CoverageReservation[],
  startAt: Date,
) {
  const before = coveredIds(packages, reservations);
  return reservations
    .filter((r) => {
      const others = reservations.filter((o) => o.id !== r.id);
      const after = coveredIds(packages, [...others, { id: "new", startAt }]);
      return (
        after.has("new") &&
        others.every((o) => !before.has(o.id) || after.has(o.id))
      );
    })
    .map((r) => r.id);
}
