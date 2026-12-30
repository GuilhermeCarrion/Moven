// Fila e créditos contra um Postgres de verdade. Só roda em banco LOCAL (cria e deixa dados de teste):
//   docker run -d --rm --name moven-teste -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=teste postgres:16-alpine
//   com DATABASE_URL e DIRECT_URL = postgresql://postgres:teste@localhost:55432/postgres:
//   npx prisma migrate deploy   e   npx tsx src/worker/worker.check.ts
import assert from "node:assert/strict";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { CancelReason, JobStatus, JobType, Prisma } from "@prisma/client";
import { POST as webhook } from "@/app/api/webhooks/whatsapp/route";
import { prisma } from "@/lib/prisma";
import { formatClassTime } from "@/lib/schedule";
import { AppointmentService } from "@/server/services/AppointmentService";
import { CreditSweepService } from "@/server/services/CreditSweepService";
import { DashboardService } from "@/server/services/DashboardService";
import { RecurrenceService } from "@/server/services/RecurrenceService";
import { StudentAppointmentService } from "@/server/services/StudentAppointmentService";
import { whatsapp } from "@/server/whatsapp";
import { handleWebhookValue } from "@/server/whatsapp/inbound";
import { InboundMessage, ReplyButton } from "@/server/whatsapp/types";
import { processDueJobs } from "./processor";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Este teste só roda com DATABASE_URL em localhost");

const MIN = 60_000;
const HOUR = 60 * MIN;
const inMs = (ms: number) => new Date(Date.now() + ms);
const OPEN = { quietStart: "00:00", quietEnd: "00:00" }; // sem bloqueio, a qualquer hora do dia
const STUDENT = { type: "STUDENT" as const };
const service = new AppointmentService();
const sweep = new CreditSweepService();

// Nada sai de verdade: guarda quem receberia
let sent: string[] = [];
let asked: ReplyButton[] = []; // botões da última pergunta
let templates: { to: string; name: string; vars: string[]; buttons: string[] }[] = [];
whatsapp.sendTemplate = async (to, name, vars = [], buttons = []) => {
  sent.push(to);
  templates.push({ to, name, vars, buttons });
  return { id: randomUUID(), waId: to };
};
whatsapp.sendText = async (to, text) => {
  sent.push(text);
  return { id: randomUUID(), waId: to };
};

whatsapp.sendButtons = async (to, text, buttons) => {
  sent.push(text);
  asked = buttons;
  return { id: randomUUID(), waId: to };
};

// Mensagem do aluno chegando pelo webhook; devolve a resposta (undefined = ficou em silêncio)
async function receive(
  academyId: string,
  phone: string,
  msg: Pick<InboundMessage, "text" | "button" | "interactive">,
): Promise<string | undefined> {
  sent = [];
  asked = [];
  await handleWebhookValue({
    metadata: { phone_number_id: academyId },
    messages: [{ id: randomUUID(), from: "55" + phone, type: "x", ...msg }],
  });
  assert.ok(sent.length <= 1);
  return sent[0];
}
const tap = (academyId: string, phone: string, payload: string) =>
  receive(academyId, phone, { button: { payload, text: "x" } });
const tapReply = (academyId: string, phone: string, id: string) =>
  receive(academyId, phone, { interactive: { button_reply: { id, title: "x" } } });
const type = (academyId: string, phone: string, body: string) =>
  receive(academyId, phone, { text: { body } });

const newPhone = () => "189" + randomInt(10_000_000, 99_999_999);
const statusOf = async (id: string) =>
  (await prisma.appointment.findUniqueOrThrow({ where: { id } })).status;
const classTime = async (sessionId: string, minusHours = 0) => {
  const s = await prisma.classSession.findUniqueOrThrow({ where: { id: sessionId } });
  return formatClassTime(new Date(+s.startAt - minusHours * HOUR));
};

async function newAcademy(data: Partial<Prisma.AcademyCreateInput> = {}) {
  const id = randomUUID();
  await prisma.academy.create({
    data: { id, name: id, whatsappPhoneNumberId: id, ...OPEN, ...data },
  });
  const professor = await prisma.professor.create({
    data: { academyId: id, name: "Prof", phone: "", cpf: "1" },
  });
  const plan = await prisma.plan.create({
    data: { academyId: id, name: "P", credits: 5, validityDays: 30, price: 1 },
  });
  return { id, professorId: professor.id, planId: plan.id };
}
type Ctx = Awaited<ReturnType<typeof newAcademy>>;

async function newStudent(a: Ctx, credits = 5) {
  const cpf = randomUUID();
  const student = await prisma.student.create({
    data: { academyId: a.id, name: "Ana", phone: newPhone(), cpf, weightKg: 60 },
  });
  const pkg = await prisma.studentPackage.create({
    data: {
      academyId: a.id,
      studentId: student.id,
      planId: a.planId,
      creditsTotal: credits,
      creditsRemaining: credits,
      expiresAt: inMs(30 * 24 * HOUR),
      price: 1,
    },
  });
  const left = async () =>
    (await prisma.studentPackage.findUniqueOrThrow({ where: { id: pkg.id } }))
      .creditsRemaining;
  return { ...student, left };
}

async function book(
  a: Ctx,
  studentId: string,
  startsInMs: number,
  extra: { recurrenceId?: string } = {},
) {
  const session = await prisma.classSession.create({
    data: {
      academyId: a.id,
      professorId: a.professorId,
      name: "Bungee",
      capacity: 9,
      startAt: inMs(startsInMs),
    },
  });
  return await prisma.appointment.create({
    data: { academyId: a.id, studentId, classSessionId: session.id, ...extra },
  });
}

const addJob = (
  a: Ctx,
  type: JobType,
  data: Partial<Prisma.JobUncheckedCreateInput> = {},
) =>
  prisma.job.create({
    data: {
      academyId: a.id,
      type,
      payload: { to: randomUUID(), studentName: "Ana", time: "x" },
      scheduledFor: inMs(-MIN),
      ...data,
    },
  });
const reload = (id: string) => prisma.job.findUniqueOrThrow({ where: { id } });
const outcome = async (id: string) => {
  const j = await reload(id);
  return j.status === JobStatus.SENT && !j.sentAt ? "SKIPPED" : j.status;
};

async function queue() {
  const a = await newAcademy();

  // Passa de 20 na mesma rodada, e dois workers juntos não enviam em dobro
  const many = await Promise.all(
    Array.from({ length: 45 }, () => addJob(a, "WELCOME")),
  );
  await Promise.all([processDueJobs(), processDueJobs()]);
  for (const j of many) assert.equal(await outcome(j.id), "SENT");
  const mine = new Set(many.map((j) => (j.payload as { to: string }).to));
  assert.equal(sent.filter((to) => mine.has(to)).length, 45);

  // Preso há 11 min volta e sai; há 1 min ainda é do outro worker
  const stuck = await addJob(a, "WELCOME", { status: "PROCESSING" });
  const busy = await addJob(a, "WELCOME", { status: "PROCESSING" });
  await prisma.$executeRaw`UPDATE "Job" SET "updatedAt" = ${inMs(-11 * MIN)} WHERE id = ${stuck.id}`;
  await prisma.$executeRaw`UPDATE "Job" SET "updatedAt" = ${inMs(-MIN)} WHERE id = ${busy.id}`;

  // Boas-vindas: 2h ainda sai (é a 3ª tentativa), 4h não
  const recent = await addJob(a, "WELCOME", { createdAt: inMs(-2 * HOUR) });
  const old = await addJob(a, "WELCOME", { createdAt: inMs(-4 * HOUR) });

  // Lembrete: faltando 5h sai, 57 min sai (folga de 5 min no corte de 1h), 50 min não
  const ana = await newStudent(a);
  const reminder = async (ctx: Ctx, studentId: string, ms: number) =>
    addJob(ctx, "PRESENCE_CONFIRMATION", {
      relatedId: (await book(ctx, studentId, ms)).id,
    });
  const far = await reminder(a, ana.id, 5 * HOUR);
  const near = await reminder(a, ana.id, 50 * MIN);
  const edge = await reminder(a, ana.id, 57 * MIN);
  // Academia que avisa 1h antes: a rodada sempre passa um pouco depois, e tem de sair assim mesmo
  const oneHour = await newAcademy({ reminderHours: 1 });
  const bia = await newStudent(oneHour);
  const short = await reminder(oneHour, bia.id, 50 * MIN);
  const tooShort = await reminder(oneHour, bia.id, 20 * MIN);

  // Período sem disparos agora (de 1h atrás até daqui a 1h): lembrete espera, boas-vindas não
  const hhmm = (ms: number) =>
    inMs(ms - 3 * HOUR).toISOString().slice(11, 16);
  const quiet = await newAcademy({
    quietStart: hhmm(-HOUR),
    quietEnd: hhmm(HOUR),
  });
  const caio = await newStudent(quiet);
  const held = await reminder(quiet, caio.id, 9 * HOUR);
  const welcome = await addJob(quiet, "WELCOME");

  await processDueJobs();
  assert.equal(await outcome(stuck.id), "SENT");
  assert.equal(await outcome(busy.id), "PROCESSING");
  assert.equal(await outcome(recent.id), "SENT");
  assert.equal(await outcome(old.id), "SKIPPED");
  assert.equal(await outcome(far.id), "SENT");
  assert.equal(await outcome(near.id), "SKIPPED");
  assert.equal(await outcome(edge.id), "SENT");
  assert.equal(await outcome(short.id), "SENT");
  assert.equal(await outcome(tooShort.id), "SKIPPED");
  assert.equal(await outcome(welcome.id), "SENT");
  const after = await reload(held.id);
  assert.equal(after.status, "PENDING");
  assert.equal(after.attempts, 0);
  const wait = +after.scheduledFor - Date.now();
  assert.ok(wait > 58 * MIN && wait <= 60 * MIN, `esperou ${wait / MIN} min`);
}

async function credits() {
  const a = await newAcademy(); // prazo de 4h

  // Fora do prazo e o worker ainda não passou: paga, uma vez só, mesmo com a varredura depois
  const ana = await newStudent(a);
  const late = await book(a, ana.id, 3 * HOUR);
  const r = await service.cancel(late.id, a.id, STUDENT);
  assert.equal(r.creditUsed, true);
  assert.equal(await ana.left(), 4);
  await sweep.run();
  assert.equal(await ana.left(), 4);
  const events = await prisma.appointmentEvent.findMany({
    where: { appointmentId: late.id },
    orderBy: { createdAt: "asc" },
  });
  assert.deepEqual(
    events.map((e) => [e.type, e.creditRefunded]),
    [["DEBITED", null], ["CANCELLED", false]],
  );

  // Dentro do prazo: de graça
  const early = await book(a, ana.id, 5 * HOUR);
  assert.equal((await service.cancel(early.id, a.id, STUDENT)).creditUsed, false);
  assert.equal(await ana.left(), 4);

  // Aula cancelada pela academia: nunca paga, antes ou depois do débito
  const byAcademy = await book(a, ana.id, 2 * HOUR);
  await service.cancel(byAcademy.id, a.id, STUDENT, CancelReason.CLASS_CANCELLED);
  assert.equal(await ana.left(), 4);
  const debited = await book(a, ana.id, 2 * HOUR + MIN);
  await sweep.run();
  assert.equal(await ana.left(), 3);
  await service.cancel(debited.id, a.id, STUDENT, CancelReason.CLASS_CANCELLED);
  assert.equal(await ana.left(), 4);

  // Worker, recepção e aluno ao mesmo tempo: um crédito só
  for (let i = 0; i < 8; i++) {
    const s = await newStudent(a);
    const appt = await book(a, s.id, 3 * HOUR + (i + 1) * MIN);
    await Promise.allSettled([
      sweep.run(),
      service.cancel(appt.id, a.id, STUDENT),
      service.cancel(appt.id, a.id, { type: "STAFF" }, CancelReason.STAFF),
    ]);
    assert.equal(await s.left(), 4);
  }

  // Saiu da agenda fixa: cancela a de dentro do prazo; a de fora fica de pé e é cobrada pelo worker
  const template = await prisma.classTemplate.create({
    data: { academyId: a.id, name: "B", capacity: 9 },
  });
  const slot = await prisma.scheduleSlot.create({
    data: {
      academyId: a.id,
      weekday: 0,
      time: "03:33",
      professorId: a.professorId,
      templateId: template.id,
    },
  });
  const caio = await newStudent(a);
  const rec = await prisma.recurrence.create({
    data: { academyId: a.id, studentId: caio.id, scheduleSlotId: slot.id },
  });
  const extra = { recurrenceId: rec.id };
  const keep = await book(a, caio.id, 3 * HOUR + 45 * MIN, extra);
  const drop = await book(a, caio.id, 7 * HOUR, extra);
  await new RecurrenceService().setStudentSlots(caio.id, a.id, [], STUDENT);
  assert.equal(await statusOf(keep.id), "BOOKED");
  assert.equal(await statusOf(drop.id), "CANCELLED");
  await sweep.run();
  assert.equal(await caio.left(), 4);
}

// Lembrete e respostas: cada botão age na reserva dele, e só nela
async function replies() {
  const a = await newAcademy(); // prazo de 4h
  const ana = await newStudent(a);
  const next = await book(a, ana.id, 6 * HOUR);
  const later = await book(a, ana.id, 9 * HOUR);

  // Trocou de telefone depois de reservar: o lembrete vai para o de agora
  const phone = newPhone();
  await prisma.student.update({ where: { id: ana.id }, data: { phone } });
  await addJob(a, "PRESENCE_CONFIRMATION", { relatedId: later.id });
  await processDueJobs();
  const when = await classTime(later.classSessionId);
  const until = await classTime(later.classSessionId, 4);
  const [confirm, cancel] = [`confirm:${later.id}`, `cancel:${later.id}`];
  assert.deepEqual(
    templates.find((t) => t.to === "55" + phone),
    {
      to: "55" + phone,
      name: "class_reminder",
      vars: ["Ana", when, `Se não puder vir, cancele sem custo até ${until}.`],
      buttons: [confirm, cancel],
    },
  );

  // Dentro do prazo: confirma (uma vez só) e cancela a do lembrete, sem mexer na próxima
  assert.equal(
    await tap(a.id, phone, confirm),
    `Presença confirmada na aula de ${when}! Se não puder vir, cancele sem custo até ${until}.`,
  );
  assert.match((await tap(a.id, phone, confirm))!, /já está confirmada/);
  assert.equal(
    await prisma.appointmentEvent.count({
      where: { appointmentId: later.id, type: "CONFIRMED" },
    }),
    1,
  );
  assert.equal(
    await tap(a.id, phone, cancel),
    `Sua reserva na aula de ${when} foi cancelada.`,
  );
  assert.equal(await statusOf(later.id), "CANCELLED");
  assert.equal(await statusOf(next.id), "BOOKED");
  assert.equal(await ana.left(), 5);
  assert.match((await tap(a.id, phone, confirm))!, /já não está ativa/);

  // Reservou a mesma aula de novo: o lembrete antigo vale para a reserva atual
  const again = await prisma.appointment.create({
    data: { academyId: a.id, studentId: ana.id, classSessionId: later.classSessionId },
  });
  assert.match((await tap(a.id, phone, confirm))!, /Presença confirmada/);
  assert.equal(await statusOf(again.id), "CONFIRMED");
  assert.equal(await statusOf(later.id), "CANCELLED");

  // Fora do prazo: pergunta antes, e sem o segundo toque nada muda
  const bia = await newStudent(a);
  const soon = await book(a, bia.id, 3 * HOUR);
  const question = await tap(a.id, bia.phone, `cancel:${soon.id}`);
  assert.ok(question!.includes(`acabou em ${await classTime(soon.classSessionId, 4)}`));
  assert.deepEqual(asked, [
    { id: `cancel-late:${soon.id}`, title: "Cancelar mesmo assim" },
    { id: `confirm:${soon.id}`, title: "Manter minha aula" },
  ]);
  assert.ok(asked.every((b) => b.title.length <= 20)); // limite da Meta
  assert.equal(await statusOf(soon.id), "BOOKED");
  assert.equal(await bia.left(), 5);
  assert.match((await tapReply(a.id, bia.phone, `confirm:${soon.id}`))!, /confirmada.*Até lá!$/);
  assert.equal(await statusOf(soon.id), "CONFIRMED");
  assert.match(
    (await tapReply(a.id, bia.phone, `cancel-late:${soon.id}`))!,
    /foi cancelada\. O crédito desta aula foi usado\.$/,
  );
  assert.equal(await statusOf(soon.id), "CANCELLED");
  assert.equal(await bia.left(), 4);
  await sweep.run();
  assert.equal(await bia.left(), 4); // o worker não cobra de novo

  // Lembrete de dias atrás: avisa e não mexe em nada
  const past = await book(a, ana.id, -48 * HOUR);
  for (const action of ["confirm", "cancel", "cancel-late"])
    assert.match((await tap(a.id, phone, `${action}:${past.id}`))!, /já começou/);
  assert.equal(await statusOf(past.id), "BOOKED");

  // Telefone: sem o 9 é o mesmo; mãe e filha com o mesmo número, vale a dona da reserva; outro número não mexe
  const caio = await newStudent(a);
  await prisma.student.update({ where: { id: caio.id }, data: { phone } });
  const his = await book(a, caio.id, 7 * HOUR);
  const without9 = phone.slice(0, 2) + phone.slice(3);
  await tap(a.id, without9, `cancel:${his.id}`);
  assert.equal(await statusOf(his.id), "CANCELLED");
  assert.match((await tap(a.id, bia.phone, `cancel:${next.id}`))!, /use os botões/);
  const other = await newAcademy();
  assert.match((await tap(other.id, phone, `cancel:${next.id}`))!, /use os botões/);

  // Lembrete antigo (sem a reserva no botão) e texto digitado: orientam ou ficam na conversa
  assert.match((await tap(a.id, phone, "Cancelar"))!, /use os botões/);
  assert.match((await type(a.id, phone, " Cancelar "))!, /use os botões/);
  for (const body of ["não", "sim", "1", "2", `cancel:${next.id}`])
    assert.equal(await type(a.id, phone, body), undefined);
  assert.equal(await type(a.id, newPhone(), "cancelar"), undefined); // não é aluno
  assert.equal(await statusOf(next.id), "BOOKED");

  // Deu erro no meio: ainda assim responde
  const original = AppointmentService.prototype.cancel;
  AppointmentService.prototype.cancel = async () => {
    throw new Error("erro de propósito (faz parte do teste)");
  };
  assert.match((await tap(a.id, phone, `cancel:${next.id}`))!, /Não consegui concluir/);
  AppointmentService.prototype.cancel = original;
}

// Vários eventos no mesmo webhook, com um quebrado no meio, e o motivo da falha de entrega no log
async function webhookBatch() {
  const a = await newAcademy();
  const ana = await newStudent(a);
  const [one, two] = [await book(a, ana.id, 6 * HOUR), await book(a, ana.id, 8 * HOUR)];
  const change = (value: object) => ({
    value: { metadata: { phone_number_id: a.id }, ...value },
  });
  const press = (id: string) =>
    change({
      messages: [
        {
          id: randomUUID(),
          from: "55" + ana.phone,
          type: "button",
          button: { payload: `cancel:${id}`, text: "Cancelar" },
        },
      ],
    });
  const failed = change({
    statuses: [{ id: "wamid.x", status: "failed", errors: [{ code: 131042, title: "Pagamento" }] }],
  });
  const body = JSON.stringify({
    entry: [
      { changes: [press(one.id), change({ messages: [{}] })] },
      { changes: [failed, press(two.id)] },
    ],
  });

  process.env.WHATSAPP_APP_SECRET = "teste";
  const signature =
    "sha256=" + createHmac("sha256", "teste").update(body).digest("hex");
  const logs: string[] = [];
  const original = console.error;
  console.error = (...args) => logs.push(args.join(" "));
  const res = await webhook(
    new Request("http://localhost", {
      method: "POST",
      body,
      headers: { "x-hub-signature-256": signature },
    }),
  ).finally(() => (console.error = original));

  assert.equal(res.status, 200);
  assert.equal(await statusOf(one.id), "CANCELLED");
  assert.equal(await statusOf(two.id), "CANCELLED");
  assert.ok(logs.some((l) => l.includes("erro no evento")));
  assert.ok(logs.some((l) => l.includes("131042 Pagamento")));
}

// Todos os créditos presos: a aula nova entra se o aluno cancelar uma reserva, antes ou depois da última
async function swap() {
  const portal = new StudentAppointmentService();
  const a = await newAcademy();
  const s = await newStudent(a, 2); // pacote vale 30 dias
  const DAY = 24 * HOUR;
  const first = await book(a, s.id, 5 * DAY);
  const last = await book(a, s.id, 10 * DAY);
  const session = async (ms: number) =>
    (
      await prisma.classSession.create({
        data: { academyId: a.id, professorId: a.professorId, name: "Nova", capacity: 9, startAt: inMs(ms) },
      })
    ).id;

  const middle = await session(7 * DAY);
  const after = await session(15 * DAY);
  const expired = await session(40 * DAY);
  for (const id of [middle, after]) {
    const p = await portal.preview(s.id, a.id, id);
    assert.equal(p.covered, true);
    assert.deepEqual(p.options.map((o) => o.id), [last.id, first.id]);
  }
  assert.deepEqual(await portal.preview(s.id, a.id, expired), { covered: false, options: [] });

  // Sem escolher, ou se trocar não resolve: recusa e não cancela nada
  await assert.rejects(portal.book(s.id, a.id, after), /Sem crédito/);
  await assert.rejects(portal.book(s.id, a.id, expired, last.id), /não libera crédito/);
  const stranger = await book(a, (await newStudent(a)).id, 6 * DAY);
  await assert.rejects(portal.book(s.id, a.id, after, stranger.id), /não libera crédito/);
  for (const x of [first, last, stranger]) assert.equal(await statusOf(x.id), "BOOKED");

  // Troca a primeira pela aula depois da última: segue com 2 reservas e nenhum crédito gasto
  const booked = await portal.book(s.id, a.id, after, first.id);
  const old = await prisma.appointment.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(old.status, "CANCELLED");
  assert.equal(old.cancelReason, CancelReason.CREDIT_USED);
  assert.equal(await statusOf(booked.id), "BOOKED");
  assert.equal(await statusOf(last.id), "BOOKED");
  assert.equal(await s.left(), 2);
}

async function notice() {
  const a = await newAcademy();
  const late = async () =>
    (await new DashboardService().get(a.id, "2026-12", true)).lateDispatches;
  await addJob(a, "WELCOME", { scheduledFor: inMs(-44 * MIN) });
  await addJob(a, "WELCOME", { scheduledFor: inMs(HOUR), attempts: 1 }); // falhou, vai tentar de novo
  assert.equal(await late(), 0);
  await addJob(a, "WELCOME", { scheduledFor: inMs(-46 * MIN) });
  assert.equal(await late(), 1);
  await processDueJobs(); // o worker voltou
  assert.equal(await late(), 0);
}

async function main() {
  await queue();
  await credits();
  await replies();
  await webhookBatch();
  await swap();
  await notice();
  console.log("worker: ok");
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
