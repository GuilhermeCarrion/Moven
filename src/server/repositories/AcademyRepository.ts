import { prisma } from "@/lib/prisma";
import { SettingsData } from "@/schemas/schedule.schema";
import { ActorType } from "@prisma/client";

export class AcademyReposistory {
  async findById(id: string) {
    return await prisma.academy.findUnique({
      where: { id },
      select: { id: true, name: true, brandColor: true },
    });
  }

  // webhook: descobre a academia pelo numero da Meta que recebeu a mensagem
  async findByPhoneNumberId(phoneNumberId: string) {
    return await prisma.academy.findUnique({
      where: { whatsappPhoneNumberId: phoneNumberId },
      select: { id: true },
    });
  }

  async listForSweep() {
    return await prisma.academy.findMany({
      select: { id: true, cancelWindowHours: true },
    });
  }

  async getSettings(id: string) {
    return await prisma.academy.findUnique({
      where: { id },
      select: {
        cancelWindowHours: true,
        brandColor: true,
        reminderHours: true,
        planExpiryDays: true,
        quietStart: true,
        quietEnd: true,
      },
    });
  }

  async updateSettings(id: string, data: SettingsData) {
    return await prisma.academy.update({ where: { id }, data });
  }
}

export type Actor = { type: ActorType; id?: string; note?: string | null };
