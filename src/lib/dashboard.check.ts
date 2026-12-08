import assert from "node:assert/strict";
import { attentionPackages, buildRevenue } from "./dashboard";
import { currentMonth, daysUntil, monthStart, shiftMonth } from "./schedule";

// Meses e fuso: 02:00 UTC do dia 1º ainda é o mês anterior em São Paulo
assert.equal(currentMonth(new Date("2026-11-01T02:00:00Z")), "2026-10");
assert.equal(currentMonth(new Date("2026-11-01T03:00:00Z")), "2026-11");
assert.equal(shiftMonth("2026-01", -1), "2025-12");
assert.equal(shiftMonth("2026-12", 1), "2027-01");
assert.equal(monthStart("2026-11").toISOString(), "2026-11-01T03:00:00.000Z");

// Faturamento: soma do mês, mês anterior, gráfico de 6 meses e fronteira do fuso
const rev = buildRevenue(
  [
    { price: "0.10", startedAt: new Date("2026-11-10T12:00:00Z") },
    { price: "0.20", startedAt: new Date("2026-11-11T12:00:00Z") },
    { price: "280", startedAt: new Date("2026-11-01T02:00:00Z") }, // 31/10 em SP
    { price: "200", startedAt: new Date("2026-06-15T12:00:00Z") },
    { price: "999", startedAt: new Date("2026-05-31T12:00:00Z") }, // fora dos 6 meses
  ],
  "2026-11",
);
assert.equal(rev.month, 0.3); // sem erro de float
assert.equal(rev.previousMonth, 280);
assert.equal(rev.packagesSold, 2);
assert.equal(rev.byMonth.length, 6);
assert.deepEqual(rev.byMonth.at(-1), { label: "Nov", value: 0.3 });
assert.deepEqual(rev.byMonth[0], { label: "Jun", value: 200 });
assert.equal(buildRevenue([], "2026-11").month, 0);

// Dias de calendário no fuso da academia
const now = new Date("2026-11-10T15:00:00Z"); // 12:00 em SP
assert.equal(daysUntil(new Date("2026-11-10T23:00:00Z"), now), 0);
assert.equal(daysUntil(new Date("2026-11-11T02:59:00Z"), now), 0); // 23:59 em SP
assert.equal(daysUntil(new Date("2026-11-11T03:00:00Z"), now), 1);

// Pacotes pedindo atenção
const day = 86_400_000;
const pkg = (studentId: string, daysAhead: number, remaining: number, total = 8) => ({
  studentId,
  creditsTotal: total,
  creditsRemaining: remaining,
  expiresAt: new Date(now.getTime() + daysAhead * day),
  student: { name: studentId },
  plan: { name: "Plano" },
});
const names = (rows: ReturnType<typeof pkg>[]) =>
  attentionPackages(rows, now).map((p) => p.student);

assert.deepEqual(names([pkg("tranquilo", 20, 5)]), []);
assert.deepEqual(names([pkg("vence7", 7, 5)]), ["vence7"]);
assert.deepEqual(names([pkg("vence8", 8, 5)]), []);
assert.deepEqual(names([pkg("zerado", 20, 0)]), ["zerado"]);
assert.deepEqual(names([pkg("vencido", -2, 5)]), ["vencido"]);
assert.deepEqual(names([pkg("antigo", -31, 5)]), []); // saiu da lista
// renovou: o pacote novo vale e o aluno sai da lista
assert.deepEqual(names([pkg("renovou", -2, 5), pkg("renovou", 25, 8)]), []);
assert.deepEqual(names([pkg("renovou2", 3, 5), pkg("renovou2", 25, 8)]), []);
// comprou um menor em cima de um zerado: o que tem crédito manda
assert.deepEqual(names([pkg("ok", 40, 0), pkg("ok", 20, 4)]), []);
// só um por aluno, com o pacote certo
const twice = attentionPackages([pkg("dois", -5, 2), pkg("dois", -2, 3)], now);
assert.equal(twice.length, 1);
assert.equal(twice[0].daysLeft, -2);
// venceu hoje mais cedo conta como vencido
assert.equal(attentionPackages([pkg("hoje", -0.1, 2)], now)[0].daysLeft, -1);
// ordem: vencidos, sem créditos, vencendo (o mais urgente primeiro)
assert.deepEqual(
  names([pkg("v5", 5, 1), pkg("v1", 1, 1), pkg("z", 20, 0), pkg("x2", -2, 1), pkg("x9", -9, 1)]),
  ["x2", "x9", "z", "v1", "v5"],
);

console.log("dashboard: ok");
