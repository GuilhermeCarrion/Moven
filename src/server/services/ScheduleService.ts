import { AppError } from "@/lib/errors";
import { AcademyReposistory } from "../repositories/AcademyRepository";
import { ProfessorRepository } from "../repositories/ProfessorRepository";
import { ScheduleRepository } from "../repositories/ScheduleRepository";
import { formatClassTime } from "@/lib/schedule";
import { Prisma } from "@prisma/client";
import { Actor } from "../repositories/AppointmentEventRepository";
import { ClassSessionRepository } from "../repositories/ClassSessionRepository";
import { ClassSessionService } from "./ClassSessionService";
import { RecurrenceService } from "./RecurrenceService";

const repo = new ScheduleRepository();
const academies = new AcademyReposistory();
const professors = new ProfessorRepository();
const sessions = new ClassSessionRepository();
const classSessionService = new ClassSessionService();
const recurrence = new RecurrenceService();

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
      templates,
      slots,
    };
  }

  async updateSettings(academyId: string, data: { cancelWindowHours: number }) {
    return await academies.updateSettings(academyId, data);
  }

  async createTemplate(academyId: string, data: TemplateData) {
    if (await repo.findTemplateByName(academyId, data.name))
      throw new AppError("Já existe um template come esse nome", 409);
    return await repo.createTemplate({ ...data, academyId });
  }

  async createSlot(
    academyId: string,
    data: {
      weekday: number;
      time: string;
      professorId: string;
      templateId: string;
    },
  ) {
    await this.assertRefs(academyId, data);
    if (await repo.findSlot(academyId, data.weekday, data.time))
      throw new AppError(
        "Já existe um horário nesse dia e hora. Se ele estiver desativado reative-o na lista.",
        409,
      );
    return await repo.createSlot({ ...data, academyId });
  }

  async updateSlot(
    id: string,
    academyId: string,
    data: SlotRefs & { active?: boolean },
    actor: Actor,
  ) {
    const slot = await repo.findSlotById(id, academyId);
    if (!slot) throw new AppError("Horario não encontrado", 404);
    await this.assertRefs(academyId, data);

    const ofSlot = { academyId, scheduleSlotId: id };
    const template =
      data.templateId && data.templateId !== slot.templateId
        ? await repo.findTemplate(data.templateId, academyId)
        : null;

    if (template)
      await this.assertCapacity(
        { ...ofSlot, templateId: slot.templateId },
        template.capacity,
      );

    await repo.updateSlot(id, academyId, data);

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
    if (data.active === false && slot.active)
      await this.closeFutureSessions(id, academyId, actor);
    if (data.active === true && !slot.active)
      await recurrence.generateAcademy(academyId);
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
  ) {
    const future = await sessions.listFuture({
      academyId,
      scheduleSlotId: slotId,
    });
    const empty = future.filter((s) => s._count.appointments === 0);
    if (empty.length) await sessions.deleteMany(empty.map((s) => s.id));
    for (const s of future.filter((s) => s._count.appointments > 0))
      await classSessionService.cancel(
        s.id,
        academyId,
        actor,
        "Horário desativado pela academia",
      );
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
