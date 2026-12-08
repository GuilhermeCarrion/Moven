// Regras de pacote contra um Postgres de verdade. Só roda em banco LOCAL (mesma receita do worker.check.ts):
//   npx prisma migrate deploy   e   npx tsx src/server/services/packages.check.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { addDays, dayEnd, dayStart, isoDay } from "@/lib/schedule";
import { packageAdjustSchema } from "@/schemas/studentPackage.schema";
import { StudentPackageService } from "./StudentPackageService";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Este teste só roda com DATABASE_URL em localhost");

const service = new StudentPackageService();
const today = isoDay();

// Recusa com esta mensagem (AppError)
async function refuses(p: Promise<unknown>, message: RegExp) {
  await assert.rejects(p, (e: Error) => message.test(e.message));
}

async function setup() {
  const academyId = randomUUID();
  await prisma.academy.create({
    data: { id: academyId, name: academyId, quietStart: "00:00", quietEnd: "00:00" },
  });
  const user = await prisma.user.create({
    data: { academyId, name: "Sofia", email: `${academyId}@t.co`, password: "x", role: "GESTOR" },
  });
  const plan = await prisma.plan.create({
    data: { academyId, name: "8 aulas", credits: 8, validityDays: 30, price: 240 },
  });
  const other = await prisma.plan.create({
    data: { academyId, name: "4 aulas", credits: 4, validityDays: 30, price: 130 },
  });
  const student = (importedAt?: Date) => {
    const cpf = randomUUID().slice(0, 11);
    return prisma.student.create({
      data: { academyId, name: "Ana", phone: "11999999999", cpf, weightKg: 60, importedAt },
    });
  };
  return { academyId, userId: user.id, plan, other, student };
}

const events = (packageId: string) =>
  prisma.packageEvent.findMany({ where: { packageId }, orderBy: { createdAt: "asc" } });

async function main() {
  const { academyId, userId, plan, other, student } = await setup();

  // Sem nada além do plano: créditos, valor e validade do plano, vale até o fim do dia
  const ana = await student();
  const first = await service.assign({ studentId: ana.id, planId: plan.id }, academyId, userId);
  assert.equal(first.creditsRemaining, 8);
  assert.equal(Number(first.price), 240);
  assert.equal(+first.startedAt, +dayStart(today));
  assert.equal(+first.expiresAt, +dayEnd(addDays(today, 30)));
  const [sale] = await events(first.id);
  assert.equal(sale.origin, "SALE");
  assert.equal(sale.actorName, "Sofia");
  // Aviso de vencimento na fila, 3 dias antes da validade
  assert.ok(await prisma.job.findFirst({ where: { relatedId: first.id, type: "PLAN_EXPIRY", status: "PENDING" } }));

  // Quem já teve pacote renova; o 1º de aluno importado é importação
  const second = await service.assign({ studentId: ana.id, planId: other.id }, academyId, userId);
  assert.equal((await events(second.id))[0].origin, "RENEWAL");
  const bia = await student(new Date());

  // Pacote do caderno: comprado mês passado, saldo 5 de 8, valor e validade próprios
  const lastMonth = addDays(today, -20);
  const notebook = await service.assign(
    { studentId: bia.id, planId: plan.id, startedAt: lastMonth, expiresAt: addDays(today, 10), creditsRemaining: 5, price: 200 },
    academyId,
    userId,
  );
  assert.equal((await events(notebook.id))[0].origin, "IMPORT");
  assert.equal(notebook.creditsTotal, 8); // a barra mostra 5 de 8
  assert.equal(+notebook.startedAt, +dayStart(lastMonth)); // a venda conta no mês da compra

  // Datas impossíveis
  const base = { studentId: bia.id, planId: plan.id };
  await refuses(service.assign({ ...base, startedAt: addDays(today, 1) }, academyId, userId), /futuro/);
  await refuses(service.assign({ ...base, startedAt: today, expiresAt: addDays(today, -1) }, academyId, userId), /antes da data da compra/);
  await refuses(service.assign({ ...base, startedAt: addDays(today, -40), expiresAt: addDays(today, -5) }, academyId, userId), /já passou/);
  assert.equal(packageAdjustSchema.safeParse({ planId: plan.id, startedAt: today, expiresAt: today, creditsRemaining: -1, price: 1, updatedAt: new Date().toISOString() }).success, false);

  // Ajuste: créditos e validade, com o antes e o depois; o aviso de vencimento acompanha
  const job = await prisma.job.findFirstOrThrow({ where: { relatedId: first.id, type: "PLAN_EXPIRY" } });
  const adj = { planId: plan.id, startedAt: today, creditsRemaining: 6, price: 240 };
  const adjusted = await service.adjust(
    first.id,
    { ...adj, expiresAt: addDays(today, 40), updatedAt: first.updatedAt.toISOString() },
    academyId,
    userId,
  );
  assert.equal(adjusted.creditsRemaining, 6);
  const log = await events(first.id);
  assert.equal(log.length, 2);
  assert.equal(log[1].origin, "ADJUST");
  assert.deepEqual(
    [(log[1].before as { creditsRemaining: number }).creditsRemaining, (log[1].after as { creditsRemaining: number }).creditsRemaining],
    [8, 6],
  );
  const moved = await prisma.job.findUniqueOrThrow({ where: { id: job.id } });
  assert.ok(+moved.scheduledFor > +job.scheduledFor, "o aviso foi para a nova validade");

  // A tela leu antes de uma mudança (ex.: aula debitada no meio): recusa
  await refuses(
    service.adjust(first.id, { ...adj, expiresAt: addDays(today, 41), updatedAt: first.updatedAt.toISOString() }, academyId, userId),
    /mudou enquanto você editava/,
  );

  // Salvar sem mudar nada não entra no histórico
  await service.adjust(first.id, { ...adj, expiresAt: addDays(today, 40), updatedAt: adjusted.updatedAt.toISOString() }, academyId, userId);
  assert.equal((await events(first.id)).length, 2);

  // Zerar os créditos esgota o pacote
  const zero = await service.adjust(
    first.id,
    { ...adj, creditsRemaining: 0, expiresAt: addDays(today, 40), updatedAt: adjusted.updatedAt.toISOString() },
    academyId,
    userId,
  );
  assert.equal(zero.status, "DEPLETED");

  // Cancelar registra, e cancelado não se ajusta mais
  await service.cancel(second.id, academyId, userId);
  const cancelLog = await events(second.id);
  assert.equal(cancelLog.at(-1)!.origin, "CANCEL");
  const cancelled = await prisma.studentPackage.findUniqueOrThrow({ where: { id: second.id } });
  await refuses(
    service.adjust(second.id, { ...adj, planId: other.id, expiresAt: addDays(today, 30), updatedAt: cancelled.updatedAt.toISOString() }, academyId, userId),
    /cancelado/,
  );

  console.log("pacotes: ok");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
