import {
  ClassSessionSchema,
  ClassSessionUpdateSchema,
} from "@/schemas/classSession.schema";
import { ClassSessionRepository } from "../repositories/ClassSessionRepository";
import { AppError } from "@/lib/errors";
import { CancelReason, ClassSessionStatus } from "@prisma/client";
import { Actor } from "../repositories/AppointmentEventRepository";
import { AppointmentRepository } from "../repositories/AppointmentRepository";
import { AppointmentService } from "./AppointmentService";
import { ProfessorRepository } from "../repositories/ProfessorRepository";
import { AcademyReposistory } from "../repositories/AcademyRepository";

const repository = new ClassSessionRepository();
const academies = new AcademyReposistory();
const appointmentRepository = new AppointmentRepository();
const appointmentService = new AppointmentService();
const professors = new ProfessorRepository();

export class ClassSessionService {
  async create(data: ClassSessionSchema, academyId: string) {
    await this.assertProfessor(data.professorId, academyId);

    // Aula cancelada continua no histórico e segura o horário (@@unique([academyId, startAt]))
    const taken = await repository.findByStart(academyId, data.startAt);
    if (taken)
      throw new AppError(
        taken.status === ClassSessionStatus.CANCELLED
          ? "Este horário tem uma aula cancelada, que fica no histórico. Escolha outro horário."
          : "Já existe uma aula neste horário.",
        409,
      );

    return await repository.create({ ...data, academyId });
  }

  async list(academyId: string, from?: Date, to?: Date) {
    const [sessions, settings] = await Promise.all([
      repository.findAll(academyId, from, to),
      academies.getSettings(academyId),
    ]);
    const deadline =
      Date.now() + (settings?.cancelWindowHours ?? 4) * 3_600_000;
    // o painel avisa ao agendar: passado o prazo, o aluno já não consegue cancelar
    return sessions.map((s) => ({
      ...s,
      cancelClosed: s.startAt.getTime() <= deadline,
    }));
  }

  async listByIds(ids: string[], academyId: string) {
    return await repository.findManyByIds(ids, academyId);
  }

  // Vale só para esta aula. Mudou o que veio do template: a aula se solta dele,
  // senão a próxima edição do template sobrescreveria o que foi feito aqui
  async update(id: string, data: ClassSessionUpdateSchema, academyId: string) {
    const session = await this.findChangeable(id, academyId);

    const reserved = session._count.appointments;
    if (data.capacity < reserved)
      throw new AppError(
        `A capacidade não pode ficar abaixo das ${reserved} reservas desta aula.`,
        409,
      );
    if (data.professorId !== session.professorId)
      await this.assertProfessor(data.professorId, academyId);

    const customized =
      data.name !== session.name ||
      data.durationMin !== session.durationMin ||
      data.capacity !== session.capacity ||
      data.minCapacity !== session.minCapacity;

    return await repository.update(
      id,
      customized ? { ...data, templateId: null } : data,
    );
  }

  // Academia cancela UMA aula: toda a reserva ativa é cancelada e o crédito volta
  async cancel(
    id: string,
    academyId: string,
    actor: Actor,
    note = "Aula cancelada pela academia",
  ) {
    await this.findChangeable(id, academyId);

    // Reservas primeiro: se algo falhar no meio, a aula continua aberta e dá pra tentar denovo
    const active = (
      await appointmentRepository.findAllBySession(id, academyId)
    ).filter((a) => a.status === "BOOKED" || a.status === "CONFIRMED");
    for (const a of active) {
      await appointmentService.cancel(
        a.id,
        academyId,
        actor,
        CancelReason.CLASS_CANCELLED,
        note,
      );
    }

    await repository.setStatus(id, ClassSessionStatus.CANCELLED);
  }

  // Aula cancelada ou que já começou é histórico: não muda mais
  private async findChangeable(id: string, academyId: string) {
    const session = await repository.findById(id, academyId);
    if (!session) throw new AppError("Aula não encontrada", 404);
    if (session.status === ClassSessionStatus.CANCELLED)
      throw new AppError("Esta aula já está cancelada", 409);
    if (session.startAt <= new Date())
      throw new AppError("Esta aula já começou e não pode mais ser alterada", 409);
    return session;
  }

  // O id vem do front: precisa ser desta academia e estar ativo
  private async assertProfessor(id: string, academyId: string) {
    const professor = await professors.findById(id, academyId);
    if (!professor || !professor.active)
      throw new AppError("Professor inválido ou inativo", 409);
  }
}
