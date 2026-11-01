import { ClassSessionSchema } from "@/schemas/classSession.schema";
import { ClassSessionRepository } from "../repositories/ClassSessionRepository";
import { AppError } from "@/lib/errors";
import { CancelReason, ClassSessionStatus } from "@prisma/client";
import { Actor } from "../repositories/AppointmentEventRepository";
import { AppointmentRepository } from "../repositories/AppointmentRepository";
import { AppointmentService } from "./AppointmentService";

const repository = new ClassSessionRepository();
const appointmentRepository = new AppointmentRepository();
const appointmentService = new AppointmentService();

export class ClassSessionService {
  async create(data: ClassSessionSchema, academyId: string) {
    // Prisma já garante a unicidade via @@unique([academyId, startAt]) no schema
    return await repository.create({ ...data, academyId });
  }

  async list(academyId: string, from?: Date, to?: Date) {
    return await repository.findAll(academyId, from, to);
  }

  async listByIds(ids: string[], academyId: string) {
    return await repository.findManyByIds(ids, academyId);
  }

  async update(
    id: string,
    data: Partial<ClassSessionSchema>,
    academyId: string,
  ) {
    const classSession = await repository.findById(id, academyId);

    if (!classSession) throw new AppError("Aula não encontrada", 404);

    return await repository.update(id, data);
  }

  // Academia cancela UMA aula: toda a reserva ativa é cancelada e o crédito volta
  async cancel(
    id: string,
    academyId: string,
    actor: Actor,
    note = "Aula cancelada pela academia",
  ) {
    const session = await repository.findById(id, academyId);
    if (!session) throw new AppError("Aula não encontrada", 409);
    if (session.status === ClassSessionStatus.CANCELLED)
      throw new AppError("Esta aula já está cancelada", 409);
    if (session.startAt <= new Date())
      throw new AppError("Esta aula já começou e não pode ser cancelada", 409);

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
}
