import {
  cancelNotice,
  daysUntil,
  formatClassTime,
  reminderCutoffMin,
} from "@/lib/schedule";
import { prisma } from "@/lib/prisma";
import { InboxService } from "@/server/services/InboxService";
import { whatsapp } from "@/server/whatsapp";
import { Job, JobType } from "@prisma/client";

const inbox = new InboxService();

const HOUR_MS = 3_600_000;
const WELCOME_MAX_AGE_MS = 3 * HOUR_MS; // cabe as 3 tentativas, que são de hora em hora
// O lembrete liberado no fim do bloqueio (07:00 para a aula das 08:00) é lido pelo worker instantes
// depois e já falta "menos de 1h". A folga deixa ele sair; a aula das 07:30 continua sem lembrete
const CUTOFF_GRACE_MS = 5 * 60_000;

// "skipped": não havia o que enviar (ex.: reserva cancelada) ou já passou da hora. Não pode aparecer como enviado
type JobHandler = (
  job: Job & { academy: { reminderHours: number } },
) => Promise<void | "skipped">;

// Cada tipo de job executa sua função
export const handlers: Record<JobType, JobHandler> = {
  PRESENCE_CONFIRMATION: async (job) => {
    // Verifica se esta "pendente" ainda, qualquer outro, pula.
    const appt = job.relatedId
      ? await prisma.appointment.findUnique({
          where: { id: job.relatedId },
          select: {
            status: true,
            studentId: true,
            classSession: { select: { startAt: true } },
            student: { select: { name: true, phone: true } },
            academy: { select: { cancelWindowHours: true } },
          },
        })
      : null;

    // Pula se não está mais pendente, se a aula ja começou ou se está em cima da hora
    if (
      appt?.status !== "BOOKED" ||
      appt.classSession.startAt.getTime() - Date.now() <
        reminderCutoffMin(job.academy.reminderHours) * 60_000 - CUTOFF_GRACE_MS
    )
      return "skipped";

    // Nome e telefone de agora: a reserva pode ter sido feita semanas antes
    const { student, classSession, academy } = appt;
    const time = formatClassTime(classSession.startAt);

    const sent = await whatsapp.sendTemplate(
      "55" + student.phone,
      "class_reminder",
      [
        student.name,
        time,
        cancelNotice(classSession.startAt, academy.cancelWindowHours),
      ],
      // A resposta age nesta reserva, não na próxima aula
      [`confirm:${job.relatedId}`, `cancel:${job.relatedId}`],
    );
    await inbox.recordOutbound(job.academyId, sent, {
      type: "template",
      text: `Lembrete de aula: ${time}`,
      studentId: appt.studentId,
    });

    await prisma.appointment.update({
      where: { id: job.relatedId! },
      data: { confirmationSentAt: new Date() },
    });
  },
  WELCOME: async (job) => {
    // Worker ficou parado: boas-vindas horas depois só confunde
    if (Date.now() - job.createdAt.getTime() > WELCOME_MAX_AGE_MS)
      return "skipped";

    const p = job.payload as { to: string; studentName: string };
    const sent = await whatsapp.sendTemplate(p.to, "welcome", [p.studentName]);
    await inbox.recordOutbound(job.academyId, sent, {
      type: "template",
      text: "Mensagem de boas-vindas",
      studentId: job.relatedId,
    });
  },
  PLAN_EXPIRY: async (job) => {
    // Pula se o pacote não está mais ativo ou aluno renovou (outro ativo vencendo depois)
    const pkg = job.relatedId
      ? await prisma.studentPackage.findUnique({
          where: { id: job.relatedId },
          select: { status: true, studentId: true, expiresAt: true },
        })
      : null;
    if (pkg?.status !== "ACTIVE" || pkg.expiresAt <= new Date())
      return "skipped";

    const renewed = await prisma.studentPackage.findFirst({
      where: {
        studentId: pkg.studentId,
        status: "ACTIVE",
        expiresAt: { gt: pkg.expiresAt },
      },
      select: { id: true },
    });
    if (renewed) return "skipped";

    const p = job.payload as { to: string; studentName: string };
    // Contado no envio: o prazo muda em Configurações e o bloqueio pode adiantar a mensagem
    const daysLeft = Math.max(1, daysUntil(pkg.expiresAt));
    const sent = await whatsapp.sendTemplate(p.to, "plan_expiry", [
      p.studentName,
      String(daysLeft),
    ]);
    await inbox.recordOutbound(job.academyId, sent, {
      type: "template",
      text: `Aviso: plano vence em ${daysLeft} ${daysLeft === 1 ? "dia" : "dias"}`,
      studentId: pkg.studentId,
    });
  },
};
