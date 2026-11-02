import { prisma } from "@/lib/prisma";
import { ClassSessionSchema } from "@/schemas/classSession.schema";
import { AppointmentStatus, ClassSessionStatus, Prisma } from "@prisma/client";

export class ClassSessionRepository {
  async create(data: ClassSessionSchema & { academyId: string }) {
    return await prisma.classSession.create({ data });
  }

  async findAll(academyId: string, from?: Date, to?: Date) {
    return await prisma.classSession.findMany({
      where: {
        academyId,
        ...(from || to
          ? {
              startAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lt: to } : {}),
              },
            }
          : {}),
      },
      include: {
        professor: { select: { name: true } },
        _count: {
          select: {
            appointments: {
              where: {
                status: {
                  in: [AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED],
                },
              },
            },
          },
        },
      },
      orderBy: { startAt: "asc" },
    });
  }

  async findById(id: string, academyId: string) {
    return await prisma.classSession.findFirst({
      where: { id, academyId },
      include: {
        _count: {
          select: {
            appointments: {
              where: {
                status: {
                  in: [AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED],
                },
              },
            },
          },
        },
      },
    });
  }

  async findByStart(academyId: string, startAt: Date) {
    return await prisma.classSession.findUnique({
      where: { academyId_startAt: { academyId, startAt } },
      select: { status: true },
    });
  }

  async findManyByIds(ids: string[], academyId: string) {
    if (ids.length === 0) return [];

    return await prisma.classSession.findMany({
      where: { id: { in: ids }, academyId },
      select: { id: true, name: true, startAt: true, durationMin: true },
    });
  }

  // Aula que já existe no horario (inclusive cancelada) é ignorada: o @@unique decide
  async createManyIngoringExisting(data: Prisma.ClassSessionCreateManyInput[]) {
    return await prisma.classSession.createMany({ data, skipDuplicates: true });
  }

  async listBySlots(
    academyId: string,
    slotIds: string[],
    from: Date,
    to: Date,
  ) {
    return await prisma.classSession.findMany({
      where: {
        academyId,
        status: "OPEN",
        restricted: false, // agenda fixa não reserva aula restrita
        scheduleSlotId: { in: slotIds },
        startAt: { gt: from, lte: to },
      },
      select: { id: true, startAt: true, scheduleSlotId: true },
      orderBy: { startAt: "asc" },
    });
  }

  async update(id: string, data: Prisma.ClassSessionUncheckedUpdateInput) {
    return await prisma.classSession.update({
      where: { id },
      data,
    });
  }

  // Aulas que ainda não começaram: é só nelas que uma mudança geral vale (passado é histórico)
  async listFuture(where: Prisma.ClassSessionWhereInput) {
    return await prisma.classSession.findMany({
      where: { ...where, status: "OPEN", startAt: { gt: new Date() } },
      select: {
        id: true,
        startAt: true,
        _count: { select: { appointments: true } }, // qualquer status: se tem, é historico
        appointments: {
          where: {
            status: {
              in: [AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED],
            },
          },
          select: { id: true },
        },
      },
      orderBy: { startAt: "asc" },
    });
  }

  async updateFuture(
    where: Prisma.ClassSessionWhereInput,
    data: Prisma.ClassSessionUncheckedUpdateManyInput,
  ) {
    return await prisma.classSession.updateMany({
      where: { ...where, status: "OPEN", startAt: { gt: new Date() } },
      data,
    });
  }

  async deleteMany(ids: string[]) {
    return await prisma.classSession.deleteMany({ where: { id: { in: ids } } });
  }

  async setStatus(id: string, status: ClassSessionStatus) {
    return await prisma.classSession.update({
      where: { id },
      data: { status },
    });
  }
}
