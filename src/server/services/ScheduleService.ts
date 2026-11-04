import { AppError } from "@/lib/errors";
import { AcademyReposistory } from "../repositories/AcademyRepository";
import { ProfessorRepository } from "../repositories/ProfessorRepository";
import { ScheduleRepository } from "../repositories/ScheduleRepository";
import { formatClassTime, WEEKDAYS } from "@/lib/schedule";
import { Prisma } from "@prisma/client";
import { Actor } from "../repositories/AppointmentEventRepository";
import { ClassSessionRepository } from "../repositories/ClassSessionRepository";
import { RecurrenceRepository } from "../repositories/RecurrenceRepository";
import { ClassSessionService } from "./ClassSessionService";
import { RecurrenceService } from "./RecurrenceService";
import { JobService } from "./JobService";
import { SettingsData } from "@/schemas/schedule.schema";

const repo = new ScheduleRepository();
const academies = new AcademyReposistory();
const professors = new ProfessorRepository();
const sessions = new ClassSessionRepository();
const recurrences = new RecurrenceRepository();
const classSessionService = new ClassSessionService();
const recurrence = new RecurrenceService();
const jobs = new JobService();

type TemplateData = {
  name: string;
  durationMin: number;
  capacity: number;
  minCapacity: number;
};

// O que a aula copia do template
const fromTemplate = (t: TemplateData & { id: string }) => ({
  templateId: t.id,
  name: t.name,
  durationMin: t.durationMin,
  capacity: t.capacity,
  minCapacity: t.minCapacity,
});

type SlotRefs = { professorId?: string; templateId?: string };

export class ScheduleService {
  // a tela inteira em uma busca
  async get(academyId: string) {
    const [settings, templates, slots] = await Promise.all([
      academies.getSettings(academyId),
      repo.listTemplates(academyId),
      repo.listSlots(academyId),
    ]);
    return {
      cancelWindowHours: settings?.cancelWindowHours ?? 4,
      brandColor: settings?.brandColor ?? null,
      reminderHours: settings?.reminderHours ?? 12,
      planExpiryDays: settings?.planExpiryDays ?? 3,
      quietStart: settings?.quietStart ?? "22:00",
      quietEnd: settings?.quietEnd ?? "07:00",
      templates,
      slots,
    };
  }

  async updateSettings(academyId: string, data: SettingsData) {
    const updated = await academies.updateSettings(academyId, data);
    // O que ainda está na fila segue a regra nova
    if (
      data.reminderHours !== undefined ||
      data.planExpiryDays !== undefined ||
      data.quietStart !== undefined ||
      data.quietEnd !== undefined
    )
      await jobs.reschedule(academyId, updated);
    return updated;
  }

  async createTemplate(academyId: string, data: TemplateData) {
    if (await repo.findTemplateByName(academyId, data.name))
      throw new AppError("Já existe um template come esse nome", 409);
    return await repo.createTemplate({ ...data, academyId });
  }

  // O mesmo horário em vários dias. Conflito em qualquer um: não cria nenhum e explica quais
  async createSlots(
    academyId: string,
    data: {
      weekdays: number[];
      time: string;
      professorId: string;
      templateId: string;
      restricted?: boolean;
    },
  ) {
    const { weekdays, ...slot } = data;
    await this.assertRefs(academyId, slot);

    const taken = await repo.findSlotsAt(academyId, weekdays, slot.time);
    if (taken.length)
      throw new AppError(
        `Já existe horário às ${slot.time} em: ${taken.map((t) => WEEKDAYS[t.weekday]).join(", ")}. Nada foi criado. Se ele estiver desativado, reative-o na grade.`,
        409,
      );

    await repo.createSlots(
      weekdays.map((weekday) => ({ ...slot, weekday, academyId })),
    );
    await recurrence.generateSessions(academyId); // as aulas já aparecem na agenda e no portal
  }

  async updateSlot(
    id: string,
    academyId: string,
    data: SlotRefs & {
      active?: boolean;
      weekday?: number;
      time?: string;
      restricted?: boolean;
    },
    actor: Actor,
  ) {
    const slot = await repo.findSlotById(id, academyId);
    if (!slot) throw new AppError("Horario não encontrado", 404);
    await this.assertRefs(academyId, data);

    const moved =
      (data.weekday !== undefined && data.weekday !== slot.weekday) ||
      (data.time !== undefined && data.time !== slot.time);
    if (
      moved &&
      (await repo.findSlot(
        academyId,
        data.weekday ?? slot.weekday,
        data.time ?? slot.time,
      ))
    )
      throw new AppError(
        "Já existe um horário nesse dia e hora. Se ele estiver desativado, reative-o na grade.",
        409,
      );

    const ofSlot = { academyId, scheduleSlotId: id };
    const template =
      data.templateId && data.templateId !== slot.templateId
        ? await repo.findTemplate(data.templateId, academyId)
        : null;

    // se mudou dia/hora as aulas atuais saem, então a capacidade delas não importa
    if (template && !moved)
      await this.assertCapacity(
        { ...ofSlot, templateId: slot.templateId },
        template.capacity,
      );

    await repo.updateSlot(id, academyId, data);

    // Dia/hora novos são outro compromisso: as aulas antigas saem e quem tinha na agenda fixa fica sem
    if (moved) {
      await this.closeFutureSessions(
        id,
        academyId,
        actor,
        "Horário alterado pela academia",
      );
      await recurrences.deactivateBySlot(id);
    }

    if (data.professorId && data.professorId !== slot.professorId)
      await sessions.updateFuture(
        { ...ofSlot, professorId: slot.professorId },
        { professorId: data.professorId },
      );
    if (template)
      await sessions.updateFuture(
        { ...ofSlot, templateId: slot.templateId },
        fromTemplate(template),
      );
    if (data.restricted !== undefined && data.restricted !== slot.restricted) {
      await sessions.updateFuture(
        { ...ofSlot, restricted: slot.restricted },
        { restricted: data.restricted },
      );
      // Restrita não tem agenda fixa. Quem já tem reserva continua inscrito
      if (data.restricted) await recurrences.deactivateBySlot(id);
    }
    if (data.active === false && slot.active)
      await this.closeFutureSessions(
        id,
        academyId,
        actor,
        "Horário desativado pela academia",
      );
    if (moved || (data.active === true && !slot.active))
      await recurrence.generateAcademy(academyId);
  }

  // Exclusão definitiva: só horário desativado que nunca gerou aula; o resto fica desativado
  async removeSlot(id: string, academyId: string) {
    const slot = await repo.findSlotById(id, academyId);
    if (!slot) throw new AppError("Horário não encontrado", 404);
    if (slot.active)
      throw new AppError("Desative o horário antes de excluir.", 409);
    if (await repo.countSessions(id))
      throw new AppError(
        "Não é possível excluir: este horário já tem aulas no histórico. Ele continua desativado.",
        409,
      );

    await repo.deleteSlot(id);
  }

  async updateTemplate(id: string, academyId: string, data: TemplateData) {
    const template = await repo.findTemplate(id, academyId);
    if (!template) throw new AppError("Template não encontrado", 404);
    if (
      data.name !== template.name &&
      (await repo.findTemplateByName(academyId, data.name))
    )
      throw new AppError("Já existe um template com esse nome", 409);

    const ofTemplate = { academyId, templateId: id };
    await this.assertCapacity(ofTemplate, data.capacity);
    await repo.updateTemplate(id, data);
    await sessions.updateFuture(ofTemplate, fromTemplate({ ...data, id }));
  }

  // Professor e template vem do front: precisa ser desta academia (e o professor ativo)
  private async assertRefs(academyId: string, data: SlotRefs) {
    if (data.professorId) {
      const p = await professors.findById(data.professorId, academyId);
      if (!p || !p.active)
        throw new AppError("Professor inválido ou inativo", 409);
    }
    if (
      data.templateId &&
      !(await repo.findTemplate(data.templateId, academyId))
    )
      throw new AppError("Template não encontrado", 404);
  }

  // Horário desativado: aula futura sem nenhuma reserva (nem cancelada) é só previsão e é apagada;
  // com reserva é histórico e é cancelada em cascata (crédito devolvido)
  private async closeFutureSessions(
    slotId: string,
    academyId: string,
    actor: Actor,
    note: string,
  ) {
    const future = await sessions.listFuture({
      academyId,
      scheduleSlotId: slotId,
    });
    const empty = future.filter((s) => s._count.appointments === 0);
    if (empty.length) await sessions.deleteMany(empty.map((s) => s.id));
    for (const s of future.filter((s) => s._count.appointments > 0))
      await classSessionService.cancel(s.id, academyId, actor, note);
  }

  // Capacidade nova nunca abaixo das reservas de uma aula futura que vai mudar
  private async assertCapacity(
    where: Prisma.ClassSessionWhereInput,
    capacity: number,
  ) {
    const full = (await sessions.listFuture(where)).filter(
      (s) => s.appointments.length > capacity,
    );
    if (full.length)
      throw new AppError(
        `A capacidade ${capacity} fica abaixo das reservas de: ${full.map((s) => formatClassTime(s.startAt)).join(", ")}. Ajuste essas aulas antes.`,
        409,
      );
  }
}
