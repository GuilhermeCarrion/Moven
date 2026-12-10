// Importação contra um Postgres de verdade. Só roda em banco LOCAL (mesma receita do packages.check.ts):
//   npx prisma migrate deploy   e   npx tsx src/server/services/studentImport.check.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { studentImportSchema } from "@/schemas/students.schema";
import { DashboardRepository } from "../repositories/DashboardRepository";
import { StudentService } from "./StudentService";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Este teste só roda com DATABASE_URL em localhost");

const service = new StudentService();
const row = (name: string, cpf: string, extra = {}) => ({
  name,
  cpf,
  phone: "18999990000",
  heightCm: 165,
  weightKg: 60,
  ...extra,
});

async function main() {
  const academyId = randomUUID();
  await prisma.academy.create({ data: { id: academyId, name: academyId } });
  // Aluna que já existia: a importação não pode mexer nela
  await prisma.student.create({ data: { ...row("Original", "52998224725"), academyId } });

  const list = studentImportSchema.parse([
    row("Nova Planilha", "52998224725"), // já existe
    row("Bia Primeira", "11144477735"),
    row("Bia Última", "11144477735", { email: "bia@t.co", birthDate: "1995-06-05" }), // repetida: vale esta
    row("Caio", "12345678909", { email: "" }),
  ]);
  assert.deepEqual(await service.importMany(list, academyId), { created: 2, skipped: 2 });

  const all = await prisma.student.findMany({ where: { academyId }, orderBy: { name: "asc" } });
  assert.deepEqual(all.map((s) => s.name), ["Bia Última", "Caio", "Original"]);
  const [bia, caio, original] = all;
  assert.ok(bia.importedAt && caio.importedAt);
  assert.equal(original.importedAt, null); // não foi tocada
  assert.equal(bia.email, "bia@t.co");
  assert.equal(bia.birthDate?.toISOString(), "1995-06-05T00:00:00.000Z");
  assert.equal(caio.email, null); // "" vira null, igual ao cadastro

  // Sem boas-vindas; e o Início só conta a aluna cadastrada à mão como nova
  assert.equal(await prisma.job.count({ where: { academyId } }), 0);
  const month = [new Date(Date.now() - 86_400_000), new Date(Date.now() + 86_400_000)] as const;
  assert.equal(await new DashboardRepository().countNewStudents(academyId, ...month), 1);

  // Importar de novo: ninguém duplica
  assert.deepEqual(await service.importMany(list, academyId), { created: 0, skipped: 4 });
  assert.equal(await prisma.student.count({ where: { academyId } }), 3);

  // A API recusa lista vazia e aluno fora da regra, mesmo que a tela deixe passar
  assert.equal(studentImportSchema.safeParse([]).success, false);
  assert.equal(studentImportSchema.safeParse([row("Pesada", "23456789092", { weightKg: 111 })]).success, false);

  console.log("importação: ok");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
