import type { DashboardPackage } from "@/components/dashboard/types";
import { currentMonth, daysUntil, monthShortLabel, shiftMonth } from "./schedule";

const TREND_MONTHS = 6;
export const WARN_DAYS = 7; // vencendo: o mesmo limite da tela de Alunos
export const EXPIRED_DAYS = 30; // depois disso o vencido sai da lista

// Faturamento: a venda conta no mês da data da compra, pelo preço congelado no pacote
export function buildRevenue(
  sales: { price: unknown; startedAt: Date }[],
  month: string,
) {
  const months = Array.from({ length: TREND_MONTHS }, (_, i) =>
    shiftMonth(month, i - TREND_MONTHS + 1),
  );
  const cents = new Map(months.map((m) => [m, 0])); // centavos: somar reais acumula erro de float
  let packagesSold = 0;

  for (const sale of sales) {
    const m = currentMonth(sale.startedAt);
    const sum = cents.get(m);
    if (sum === undefined) continue;
    cents.set(m, sum + Math.round(Number(sale.price) * 100));
    if (m === month) packagesSold++;
  }

  const value = (m: string) => (cents.get(m) ?? 0) / 100;
  return {
    month: value(month),
    previousMonth: value(shiftMonth(month, -1)),
    packagesSold,
    byMonth: months.map((m) => ({ label: monthShortLabel(m), value: value(m) })),
  };
}

type PackageRow = {
  studentId: string;
  creditsTotal: number;
  creditsRemaining: number;
  expiresAt: Date;
  student: { name: string };
  plan: { name: string };
};

// Um por aluno. Quem tem pacote com crédito e validade é avaliado por ele (quem renovou não aparece);
// senão, pelo último que comprou
export function attentionPackages(
  rows: PackageRow[],
  now = new Date(),
): DashboardPackage[] {
  const byStudent = new Map<string, PackageRow[]>();
  for (const r of rows)
    byStudent.set(r.studentId, [...(byStudent.get(r.studentId) ?? []), r]);

  const list = [...byStudent.values()].map((mine) => {
    const usable = mine.filter((r) => r.creditsRemaining > 0 && r.expiresAt > now);
    const r = (usable.length ? usable : mine).reduce((a, b) =>
      b.expiresAt > a.expiresAt ? b : a,
    );
    return {
      studentId: r.studentId,
      student: r.student.name,
      plan: r.plan.name,
      used: r.creditsTotal - r.creditsRemaining,
      total: r.creditsTotal,
      // venceu hoje mais cedo ainda é vencido, não "vence hoje"
      daysLeft:
        r.expiresAt < now
          ? Math.min(-1, daysUntil(r.expiresAt, now))
          : daysUntil(r.expiresAt, now),
    };
  });

  const rank = (p: DashboardPackage) =>
    p.daysLeft < 0 ? 0 : p.used >= p.total ? 1 : 2;

  return list
    .filter((p) =>
      p.daysLeft < 0
        ? p.daysLeft >= -EXPIRED_DAYS
        : p.used >= p.total || p.daysLeft <= WARN_DAYS,
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) || Math.abs(a.daysLeft) - Math.abs(b.daysLeft),
    );
}
