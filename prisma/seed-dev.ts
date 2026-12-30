// Ambiente pronto para teste: apaga TUDO do banco local e cria uma academia com um aluno por situação.
//   npm run dev:banco   sobe o banco, aplica as migrações e roda este arquivo (repita para voltar ao início)
//   npm run dev:local   abre o sistema em http://localhost:3001
//
// EQUIPE (/login), todos com a senha de PASSWORD abaixo:
//   admin@teste.local · gestor@teste.local · professor@teste.local
// ALUNOS (/aluno): CPF na lista STUDENTS abaixo, nascimento 01/01/2000 para todos
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, dayStart, isoDay } from "@/lib/schedule";
import { AppointmentService } from "@/server/services/AppointmentService";
import { RecurrenceService } from "@/server/services/RecurrenceService";
import { StudentPackageService } from "@/server/services/StudentPackageService";

// Este arquivo apaga dados: só aceita o banco do docker-compose.dev.yml
if (!/@localhost:5433\/moven_dev$/.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Este seed só roda no banco local. Use: npm run dev:banco");

const PASSWORD = "teste123";
const STUDENTS = {
  troca: { name: "Ana Troca", cpf: "11111111111" }, // 4 créditos, os 4 presos na agenda fixa
  livre: { name: "Bia Livre", cpf: "22222222222" }, // agenda fixa e créditos sobrando
  cancelado: { name: "Caio Cancelado", cpf: "33333333333" }, // tem reservas, mas o pacote foi cancelado
  zerado: { name: "Duda Zerada", cpf: "44444444444" }, // usou todos os créditos
  vencido: { name: "Edu Vencido", cpf: "55555555555" }, // créditos sobrando, validade passou
  novo: { name: "Fabi Nova", cpf: "66666666666" }, // nunca teve pacote
  lota1: { name: "Gabi Lotação", cpf: "77777777777" }, // ocupam a aula lotada
  lota2: { name: "Hugo Lotação", cpf: "88888888888" },
};

const prisma = new PrismaClient();
const packages = new StudentPackageService();
const recurrences = new RecurrenceService();
const appointments = new AppointmentService();
const DAY_MS = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY_MS);

async function clear() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const names = tables.map((t) => `"${t.tablename}"`).join(", ");
  if (names) await prisma.$executeRawUnsafe(`TRUNCATE ${names} CASCADE`);
}

async function main() {
  await clear();

  const academy = await prisma.academy.create({
    data: { name: "Academia Teste", cancelWindowHours: 4 },
  });
  const academyId = academy.id;

  // Equipe
  const password = await bcrypt.hash(PASSWORD, 10);
  const user = (name: string, email: string, role: "ADMIN" | "GESTOR" | "PROFESSOR") =>
    prisma.user.create({ data: { name, email, password, role, academyId } });
  const admin = await user("Alice Admin", "admin@teste.local", "ADMIN");
  await user("Gil Gestor", "gestor@teste.local", "GESTOR");
  const teacher = await user("Paula Professora", "professor@teste.local", "PROFESSOR");
  const professor = await prisma.professor.create({
    data: { academyId, name: teacher.name, phone: "18990000099", cpf: "99999999999", userId: teacher.id },
  });

  // Planos
  const plan = await prisma.plan.create({
    data: { academyId, name: "Mensal 4 aulas", credits: 4, validityDays: 60, price: 160 },
  });
  await prisma.plan.create({
    data: { academyId, name: "Mensal 12 aulas", credits: 12, validityDays: 60, price: 390 },
  });
  await prisma.plan.create({
    data: { academyId, name: "Experimental", credits: 1, validityDays: 15, price: 30, isTrial: true },
  });

  // Grade: segunda a sexta, 07:30 e 18:30. Terça 20:00 tem só 2 vagas (aula lotada)
  const template = await prisma.classTemplate.create({
    data: { academyId, name: "Bungee Fitness", durationMin: 50, capacity: 7 },
  });
  const small = await prisma.classTemplate.create({
    data: { academyId, name: "Bungee Reduzida", durationMin: 50, capacity: 2, minCapacity: 1 },
  });
  const slot = (weekday: number, time: string, templateId = template.id) =>
    prisma.scheduleSlot.create({
      data: { academyId, weekday, time, professorId: professor.id, templateId },
    });
  const fixed: string[] = []; // segunda e quarta, 07:30
  for (const weekday of [1, 2, 3, 4, 5]) {
    const morning = await slot(weekday, "07:30");
    await slot(weekday, "18:30");
    if (weekday === 1 || weekday === 3) fixed.push(morning.id);
  }
  const full = await slot(2, "20:00", small.id);
  await recurrences.generateSessions(academyId);

  // Alunos
  const student = async ({ name, cpf }: { name: string; cpf: string }) =>
    prisma.student.create({
      data: {
        academyId,
        name,
        cpf,
        phone: "1899" + cpf.slice(0, 7),
        birthDate: new Date("2000-01-01"),
        heightCm: 165,
        weightKg: 62,
      },
    });
  const [troca, livre, cancelado, zerado, vencido] = [
    await student(STUDENTS.troca),
    await student(STUDENTS.livre),
    await student(STUDENTS.cancelado),
    await student(STUDENTS.zerado),
    await student(STUDENTS.vencido),
  ];
  await student(STUDENTS.novo);
  const crowd = [await student(STUDENTS.lota1), await student(STUDENTS.lota2)];

  const assign = (studentId: string, creditsRemaining: number, days = 60) =>
    packages.assign(
      { studentId, planId: plan.id, creditsRemaining, expiresAt: addDays(isoDay(), days) },
      academyId,
      admin.id,
    );
  const fix = (studentId: string) =>
    recurrences.setStudentSlots(studentId, academyId, fixed, { type: "STUDENT", id: studentId });

  await assign(troca.id, 4);
  await fix(troca.id);

  await assign(livre.id, 14);
  await fix(livre.id);

  const cancelledPkg = await assign(cancelado.id, 4);
  await fix(cancelado.id);
  await packages.cancel(cancelledPkg.id, academyId, admin.id);

  await assign(zerado.id, 0);

  // O sistema recusa atribuir pacote já vencido: atribui normal e volta as datas
  const expired = await assign(vencido.id, 3);
  await prisma.studentPackage.update({
    where: { id: expired.id },
    data: { startedAt: inDays(-40), expiresAt: inDays(-2) },
  });

  // Aula lotada
  const fullClass = await prisma.classSession.findFirstOrThrow({
    where: { academyId, scheduleSlotId: full.id },
    orderBy: { startAt: "asc" },
  });
  for (const s of crowd) {
    await assign(s.id, 4);
    await appointments.create(
      { studentId: s.id, classSessionId: fullClass.id },
      academyId,
      { type: "STAFF", id: admin.id },
    );
  }

  // Aula daqui a 2h, já fora do prazo de cancelamento, com a Bia reservada
  const soon = await prisma.classSession.create({
    data: {
      academyId,
      professorId: professor.id,
      name: "Bungee daqui a 2h",
      capacity: 7,
      startAt: new Date(Math.ceil((Date.now() + 2 * 3_600_000) / 60_000) * 60_000),
    },
  });
  await appointments.create(
    { studentId: livre.id, classSessionId: soon.id },
    academyId,
    { type: "STUDENT", id: livre.id },
  );

  // Uma semana de aulas que já aconteceram, com presença
  for (let d = 1; d <= 7; d++) {
    const past = await prisma.classSession.create({
      data: {
        academyId,
        professorId: professor.id,
        name: "Bungee Fitness",
        capacity: 7,
        startAt: new Date(+dayStart(addDays(isoDay(), -d)) + 9 * 3_600_000),
      },
    });
    for (const [i, s] of [livre, zerado, vencido].entries())
      await prisma.appointment.create({
        data: {
          academyId,
          studentId: s.id,
          classSessionId: past.id,
          status: "CONFIRMED",
          debitedAt: past.startAt,
          attendance: (d + i) % 4 ? "PRESENT" : "ABSENT",
        },
      });
  }

  // Mensagens: uma não lida e uma já respondida
  const talk = (s: { id: string; name: string; phone: string }, unread: number, texts: ["IN" | "OUT", string][]) =>
    prisma.conversation.create({
      data: {
        academyId,
        waId: "55" + s.phone,
        contactName: s.name,
        studentId: s.id,
        lastInboundAt: new Date(),
        lastMessageAt: new Date(),
        unreadCount: unread,
        messages: {
          create: texts.map(([direction, text], i) => ({
            direction,
            text,
            type: "text",
            status: direction === "IN" ? "RECEIVED" : "READ",
            createdAt: new Date(Date.now() - (texts.length - i) * 60_000),
          })),
        },
      },
    });
  await talk(troca, 2, [["IN", "Oi! Vou viajar na semana que vem"], ["IN", "Consigo trocar minha aula?"]]);
  await talk(livre, 0, [["IN", "Bom dia, tem aula hoje?"], ["OUT", "Bom dia! Tem sim, às 18:30."]]);

  console.log("\nAmbiente pronto. Logins no topo de prisma/seed-dev.ts");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
