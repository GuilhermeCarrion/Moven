import { prisma } from "@/lib/prisma";
import { JobStatus, JobType, Prisma } from "@prisma/client";

type CreateJobData = {
  academyId: string;
  type: JobType;
  relatedId?: string;
  payload: Prisma.InputJsonValue;
  scheduledFor?: Date;
};

export class JobRespository {
  async create(data: CreateJobData) {
    return await prisma.job.create({ data });
  }

  // Busca por job "ativo/vivo" por evento (evitar duplicidade)
  async findActiveByRelated(type: JobType, relatedId: string) {
    return await prisma.job.findFirst({
      where: {
        type,
        relatedId,
        status: {
          in: [JobStatus.PENDING, JobStatus.PROCESSING, JobStatus.SENT],
        },
      },
    });
  }

  // Job ainda na fila (não enviado) de um evento: dá para mudar o horário
  async findPendingByRelated(type: JobType, relatedId: string) {
    return await prisma.job.findFirst({
      where: { type, relatedId, status: JobStatus.PENDING },
      select: { id: true },
    });
  }

  // Pega os jobs cuja hora "chegou" e trava como PROCESSING.
  // Devolve só o que ESTE worker travou: dois ligados (ex.: durante um deploy) não enviam em dobro
  async claimDue(limit: number) {
    const due = await prisma.job.findMany({
      where: { status: JobStatus.PENDING, scheduledFor: { lte: new Date() } },
      orderBy: { scheduledFor: "asc" },
      take: limit,
      select: { id: true },
    });
    if (due.length === 0) return [];

    return await prisma.job.updateManyAndReturn({
      where: { id: { in: due.map((j) => j.id) }, status: JobStatus.PENDING },
      data: { status: JobStatus.PROCESSING },
      include: {
        academy: {
          select: { quietStart: true, quietEnd: true, reminderHours: true },
        },
      },
    });
  }

  // Worker caiu no meio do envio: o que ficou travado desde antes de "before" volta para a fila
  async releaseStuck(before: Date) {
    const { count } = await prisma.job.updateMany({
      where: { status: JobStatus.PROCESSING, updatedAt: { lt: before } },
      data: { status: JobStatus.PENDING },
    });
    return count;
  }

  // Volta para a fila com outro horário, sem contar como tentativa
  async postpone(id: string, scheduledFor: Date) {
    return await prisma.job.update({
      where: { id },
      data: { status: JobStatus.PENDING, scheduledFor },
    });
  }

  // Fila ainda não tentada da academia, com a data de referência de cada job
  async listPendingDated(academyId: string) {
    const jobs = await prisma.job.findMany({
      where: {
        academyId,
        status: JobStatus.PENDING,
        attempts: 0, // quem falhou segue o intervalo de nova tentativa
        type: { in: [JobType.PRESENCE_CONFIRMATION, JobType.PLAN_EXPIRY] },
        relatedId: { not: null },
      },
      select: { id: true, type: true, relatedId: true, scheduledFor: true },
    });
    const ids = (type: JobType) =>
      jobs.filter((j) => j.type === type).map((j) => j.relatedId!);

    const [appointments, packages] = await Promise.all([
      prisma.appointment.findMany({
        where: { id: { in: ids(JobType.PRESENCE_CONFIRMATION) } },
        select: { id: true, classSession: { select: { startAt: true } } },
      }),
      prisma.studentPackage.findMany({
        where: { id: { in: ids(JobType.PLAN_EXPIRY) } },
        select: { id: true, expiresAt: true },
      }),
    ]);
    const classAt = new Map(
      appointments.map((a) => [a.id, a.classSession.startAt]),
    );
    const expiresAt = new Map(packages.map((p) => [p.id, p.expiresAt]));

    return jobs.map((j) => ({
      ...j,
      date:
        j.type === JobType.PLAN_EXPIRY
          ? expiresAt.get(j.relatedId!)
          : classAt.get(j.relatedId!),
    }));
  }

  async setSchedule(changes: { id: string; scheduledFor: Date }[]) {
    await prisma.$transaction(
      changes.map(({ id, scheduledFor }) =>
        prisma.job.update({ where: { id }, data: { scheduledFor } }),
      ),
    );
  }

  async markSent(id: string) {
    return await prisma.job.update({
      where: { id },
      data: { status: JobStatus.SENT, sentAt: new Date() },
    });
  }

  // Concluído sem envio: sem sentAt é o que separa de uma mensagem que saiu de verdade
  async markSkipped(id: string) {
    return await prisma.job.update({
      where: { id },
      data: { status: JobStatus.SENT },
    });
  }

  // Ao falhar: reagenda como (PENDING + nova hora) ou marca como FAILED (esgotou tentivas)
  async markFailed(
    id: string,
    attempts: number,
    exhausted: boolean,
    error: string,
    nextRun: Date,
  ) {
    return await prisma.job.update({
      where: { id },
      data: exhausted
        ? { status: JobStatus.FAILED, attempts, lastError: error }
        : {
            status: JobStatus.PENDING,
            attempts,
            lastError: error,
            scheduledFor: nextRun,
          },
    });
  }
}
