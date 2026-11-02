import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export class ScheduleRepository {
  async listTemplates(academyId: string) {
    return await prisma.classTemplate.findMany({
      where: { academyId },
      orderBy: { name: "asc" },
    });
  }

  async findTemplate(id: string, academyId: string) {
    return await prisma.classTemplate.findFirst({ where: { id, academyId } });
  }

  async findTemplateByName(academyId: string, name: string) {
    return await prisma.classTemplate.findFirst({ where: { academyId, name } });
  }

  async createTemplate(data: Prisma.ClassTemplateUncheckedCreateInput) {
    return await prisma.classTemplate.create({ data });
  }

  async listSlots(academyId: string) {
    return await prisma.scheduleSlot.findMany({
      where: { academyId },
      include: {
        professor: { select: { name: true } },
        template: { select: { name: true } },
      },
      orderBy: [{ weekday: "asc" }, { time: "asc" }],
    });
  }

  async listActiviteSlotWithTemplate(academyId: string) {
    return await prisma.scheduleSlot.findMany({
      where: { academyId, active: true, professor: { active: true } },
      include: { template: true },
    });
  }

  // Restrito não entra em agenda fixa: quem inscreve é a academia
  async countSlotsForRecurrence(academyId: string, ids: string[]) {
    return await prisma.scheduleSlot.count({
      where: { academyId, active: true, restricted: false, id: { in: ids } },
    });
  }

  async findSlot(academyId: string, weekday: number, time: string) {
    return await prisma.scheduleSlot.findUnique({
      where: { academyId_weekday_time: { academyId, weekday, time } },
    });
  }

  async findSlotsAt(academyId: string, weekdays: number[], time: string) {
    return await prisma.scheduleSlot.findMany({
      where: { academyId, time, weekday: { in: weekdays } },
      select: { weekday: true },
    });
  }

  // createMany é uma instrução só: ou cria todos os dias, ou nenhum
  async createSlots(data: Prisma.ScheduleSlotCreateManyInput[]) {
    return await prisma.scheduleSlot.createMany({ data });
  }

  async countSessions(scheduleSlotId: string) {
    return await prisma.classSession.count({ where: { scheduleSlotId } });
  }

  // A agenda fixa é configuração: sai junto (horário sem aula não tem reserva)
  async deleteSlot(id: string) {
    await prisma.$transaction([
      prisma.recurrence.deleteMany({ where: { scheduleSlotId: id } }),
      prisma.scheduleSlot.delete({ where: { id } }),
    ]);
  }

  async updateSlot(
    id: string,
    academyId: string,
    data: Prisma.ScheduleSlotUncheckedUpdateInput,
  ) {
    return await prisma.scheduleSlot.updateMany({
      where: { id, academyId },
      data,
    });
  }

  async findSlotById(id: string, academyId: string) {
    return await prisma.scheduleSlot.findFirst({ where: { id, academyId } });
  }

  async updateTemplate(id: string, data: Prisma.ClassTemplateUpdateInput) {
    return await prisma.classTemplate.update({ where: { id }, data });
  }
}
