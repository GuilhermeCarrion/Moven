import { prisma } from "@/lib/prisma";
import {
  AppointmentStatus,
  ClassSessionStatus,
  JobStatus,
  StudentPackageStatus,
} from "@prisma/client";

export class DashboardRepository {
  async classesBetween(academyId: string, from: Date, to: Date) {
    return await prisma.classSession.findMany({
      where: {
        academyId,
        status: { not: ClassSessionStatus.CANCELLED },
        startAt: { gte: from, lt: to },
      },
      select: {
        name: true,
        startAt: true,
        durationMin: true,
        capacity: true,
        professor: { select: { name: true } },
        appointments: {
          where: {
            status: {
              in: [AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED],
            },
          },
          select: { status: true },
        },
      },
      orderBy: { startAt: "asc" },
    });
  }

  async countActiveStudents(academyId: string) {
    return await prisma.student.count({ where: { academyId, active: true } });
  }

  // Importado da planilha já era aluno antes do sistema: não é aluno novo do mês
  async countNewStudents(academyId: string, from: Date, to: Date) {
    return await prisma.student.count({
      where: { academyId, importedAt: null, registredAt: { gte: from, lt: to } },
    });
  }

  // Venda = pacote pago e não cancelado, no mês da data da compra. Experimental de graça não é venda
  async sales(academyId: string, from: Date, to: Date) {
    return await prisma.studentPackage.findMany({
      where: {
        academyId,
        status: { not: StudentPackageStatus.CANCELLED },
        price: { gt: 0 },
        startedAt: { gte: from, lt: to },
      },
      select: { price: true, startedAt: true },
    });
  }

  async packagesToReview(academyId: string, expiredSince: Date) {
    return await prisma.studentPackage.findMany({
      where: {
        academyId,
        status: { not: StudentPackageStatus.CANCELLED },
        expiresAt: { gte: expiredSince },
        student: { active: true },
      },
      select: {
        studentId: true,
        creditsTotal: true,
        creditsRemaining: true,
        expiresAt: true,
        student: { select: { name: true } },
        plan: { select: { name: true } },
      },
    });
  }

  // Só o que de fato saiu ou falhou: job pulado fica SENT sem sentAt
  async dispatches(academyId: string, from: Date, to: Date, take: number) {
    return await prisma.job.findMany({
      where: {
        academyId,
        updatedAt: { gte: from, lt: to },
        OR: [
          { status: JobStatus.SENT, sentAt: { not: null } },
          { status: JobStatus.FAILED },
        ],
      },
      select: {
        type: true,
        status: true,
        payload: true,
        lastError: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take,
    });
  }

  async countQueued(academyId: string, until: Date) {
    return await prisma.job.count({
      where: {
        academyId,
        status: { in: [JobStatus.PENDING, JobStatus.PROCESSING] },
        scheduledFor: { lte: until },
      },
    });
  }
}
