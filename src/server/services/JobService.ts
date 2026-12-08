import { dispatchAt, reminderAt, ReminderSettings } from "@/lib/schedule";
import { JobType, Prisma } from "@prisma/client";
import { JobRespository } from "../repositories/JobRepository";

const repository = new JobRespository();

const RETRY_DELAY_MS = 60 * 60 * 1000; // 1h entre tentativas
const STUCK_MS = 10 * 60 * 1000; // em PROCESSING há mais que isso: o worker caiu no meio
const HOUR_MS = 3_600_000;

export type DispatchSettings = ReminderSettings & { planExpiryDays: number };

export const planExpiryTarget = (expiresAt: Date, s: DispatchSettings) =>
  new Date(expiresAt.getTime() - s.planExpiryDays * 24 * HOUR_MS);

export class JobService {
  // Enfileira sem duplicar o mesmo evento
  async enqueue(data: {
    academyId: string;
    type: JobType;
    relatedId?: string;
    payload: Prisma.InputJsonValue;
    scheduledFor?: Date;
  }) {
    if (data.relatedId) {
      const existing = await repository.findActiveByRelated(
        data.type,
        data.relatedId,
      );
      if (existing) return existing; // Se já tem evento, não cria outro
    }
    return await repository.create(data);
  }

  // Aviso de vencimento de um pacote. Já tem um na fila: só muda o horário (a validade mudou).
  // Senão cria, se ainda der tempo. Um aviso já enviado não impede outro para a nova validade
  async schedulePlanExpiry(
    p: { academyId: string; packageId: string; expiresAt: Date; to: string; studentName: string },
    s: DispatchSettings,
    now = new Date(),
  ) {
    const warnAt = planExpiryTarget(p.expiresAt, s);
    const scheduledFor = dispatchAt(warnAt, s, now);
    const queued = await repository.findPendingByRelated(JobType.PLAN_EXPIRY, p.packageId);
    if (queued) return await repository.setSchedule([{ id: queued.id, scheduledFor }]);
    if (warnAt <= now) return;
    await repository.create({
      academyId: p.academyId,
      type: JobType.PLAN_EXPIRY,
      relatedId: p.packageId,
      payload: { to: p.to, studentName: p.studentName },
      scheduledFor,
    });
  }

  // Mudou a configuração: recalcula a fila. Só grava o que mudou
  async reschedule(academyId: string, s: DispatchSettings, now = new Date()) {
    const jobs = await repository.listPendingDated(academyId);
    const changes = jobs.flatMap((j) => {
      if (!j.date) return [];
      const scheduledFor =
        j.type === JobType.PLAN_EXPIRY
          ? dispatchAt(planExpiryTarget(j.date, s), s, now)
          : reminderAt(j.date, s, now);
      return +scheduledFor === +j.scheduledFor
        ? []
        : [{ id: j.id, scheduledFor }];
    });
    if (changes.length) await repository.setSchedule(changes);
    return changes.length;
  }

  async claimDue(limit: number) {
    return await repository.claimDue(limit);
  }

  // ponytail: se caiu entre enviar e marcar como enviado, a mensagem sai duas vezes (melhor que nenhuma)
  async releaseStuck() {
    return await repository.releaseStuck(new Date(Date.now() - STUCK_MS));
  }

  async postpone(id: string, scheduledFor: Date) {
    return await repository.postpone(id, scheduledFor);
  }

  async markSent(id: string) {
    return await repository.markSent(id);
  }

  async markSkipped(id: string) {
    return await repository.markSkipped(id);
  }

  // Decide se pode tentar novamente ou desistir
  async markFailed(
    job: { id: string; attempts: number; maxAttempts: number },
    error: string,
  ) {
    const attempts = job.attempts + 1;
    const exhausted = attempts >= job.maxAttempts;
    const nextRun = new Date(Date.now() + RETRY_DELAY_MS);

    return await repository.markFailed(
      job.id,
      attempts,
      exhausted,
      error,
      nextRun,
    );
  }
}
