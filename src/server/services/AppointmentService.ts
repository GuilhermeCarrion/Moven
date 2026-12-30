import { AppointmentSchema } from "@/schemas/appointment.schema";
import { AppointmentRepository } from "../repositories/AppointmentRepository";
import { ClassSessionRepository } from "../repositories/ClassSessionRepository";
import { AppError } from "@/lib/errors";
import { StudentRepository } from "../repositories/StudentRepository";
import { StudentPackageRepository } from "../repositories/StudentPackageRepository";
import {
  AttendanceStatus,
  JobType,
  AppointmentEventType,
} from "@prisma/client";
import { JobService } from "./JobService";
import { AcademyReposistory } from "../repositories/AcademyRepository";
import {
  Actor,
  AppointmentEventRepository,
} from "../repositories/AppointmentEventRepository";
import { CreditService } from "./CreditService";
import { CancelReason } from "@prisma/client";
import {
  ATTENDANCE_WINDOW_MIN,
  formatClassTime,
  reminderAt,
} from "@/lib/schedule";

const appointmentRepository = new AppointmentRepository();
const sessionRepository = new ClassSessionRepository();
const studentRepository = new StudentRepository();
const packageRepository = new StudentPackageRepository();
const eventRepository = new AppointmentEventRepository();
const jobService = new JobService();
const creditService = new CreditService();
const academies = new AcademyReposistory();

const SYSTEM: Actor = { type: "SYSTEM" };

export class AppointmentService {
  async listBySession(classSessionId: string, academyId: string) {
    return await appointmentRepository.findAllBySession(
      classSessionId,
      academyId,
    );
  }

  async create(
    data: AppointmentSchema,
    academyId: string,
    actor: Actor,
    opts: { recurrenceId?: string; releaseAppointmentId?: string } = {},
  ) {
    // Validação de aula - Existe e aberta
    const session = await sessionRepository.findById(
      data.classSessionId,
      academyId,
    );

    if (!session) throw new AppError("Aula não encontrada", 404);
    if (session.status !== "OPEN")
      throw new AppError("Esta aula não está aberta para agendamentos", 409);

    if (session.startAt.getTime() <= Date.now()) {
      throw new AppError(
        "Não é possivel agendar em uma aula que já começou",
        409,
      );
    }

    // Validação de aluno - Existe e Ativo
    const student = await studentRepository.findById(data.studentId, academyId);

    if (!student) throw new AppError("Aluno não encontrado", 404);
    if (!student.active)
      throw new AppError("Aluno inativo não pode ser agendado", 409);

    // Validação de capacidade
    if (session._count.appointments >= session.capacity)
      throw new AppError("Esta aula já atingiu a capacidade máxima", 409);

    // Validação de aluno já agendado
    const duplicate = await appointmentRepository.findActiveDuplicate(
      data.studentId,
      data.classSessionId,
    );

    if (duplicate)
      throw new AppError("Aluno já está agendado para essa aula", 409);

    // Cobertura: precisa existir credito de um pacote valido na data da aula, livre ou de uma
    // reserva que o aluno aceite cancelar (antes ou depois desta: quem escolhe é ele)
    const check = await creditService.checkNewReservation(
      data.studentId,
      academyId,
      session.startAt,
    );
    if (!check.covered || check.displaced.length > 0) {
      if (!opts.releaseAppointmentId)
        throw new AppError(
          check.covered
            ? "Esta aula vai usar o crédito de outra reserva. Escolha qual cancelar."
            : "Sem crédito para esta data. Renove seu pacote.",
          409,
        );
      // Confere antes de cancelar: senão o aluno perderia a reserva e ficaria sem a aula nova
      if (!check.releasable.includes(opts.releaseAppointmentId))
        throw new AppError(
          "A reserva escolhida não libera crédito para esta aula. Escolha outra.",
          409,
        );
      await this.release(
        opts.releaseAppointmentId,
        data.studentId,
        academyId,
        actor,
        session.startAt,
      );
    }

    const appointment = await appointmentRepository.create({
      academyId,
      studentId: data.studentId,
      classSessionId: data.classSessionId,
      recurrenceId: opts.recurrenceId ?? null,
    });

    await this.record(appointment.id, {
      academyId,
      classSessionId: data.classSessionId,
      studentId: data.studentId,
      type: AppointmentEventType.BOOKED,
      actor,
    });

    try {
      const settings = (await academies.getSettings(academyId))!;
      await jobService.enqueue({
        academyId,
        type: JobType.PRESENCE_CONFIRMATION,
        relatedId: appointment.id,
        payload: {
          to: "55" + student.phone,
          studentName: student.name,
          time: formatClassTime(session.startAt),
        },
        scheduledFor: reminderAt(session.startAt, settings),
      });
    } catch (e) {
      console.error("Falha ao enfileirar confirmação:", e);
    }

    return appointment;
  }

  async confirm(id: string, academyId: string, actor: Actor) {
    const appt = await appointmentRepository.findById(id, academyId);
    if (!appt) throw new AppError("Agendamento não encontrado", 404);

    if (appt.status === "CANCELLED")
      throw new AppError("Agendemento cancelado não pode ser confirmado", 409);

    const result = await appointmentRepository.confirm(id);

    await this.record(id, {
      academyId,
      classSessionId: appt.classSessionId,
      studentId: appt.studentId,
      type: AppointmentEventType.CONFIRMED,
      actor,
    });

    return result;
  }

  // Prazo cehgou: debita do pacote válido na data da aula. Sem crédito: cancela (rede de segurança)
  async debit(
    appt: {
      id: string;
      studentId: string;
      classSessionId: string;
      startAt: Date;
    },
    academyId: string,
  ) {
    const pkg = await packageRepository.findForDebit(
      appt.studentId,
      academyId,
      appt.startAt,
    );
    if (!pkg)
      return this.cancel(
        appt.id,
        academyId,
        SYSTEM,
        CancelReason.NO_CREDIT,
        "Crédito insuficiente no prazo",
      );
    await this.charge(appt, pkg.id, academyId);
  }

  // Quem debita é o banco, uma vez só: worker e cancelamento ao mesmo tempo não cobram em dobro
  private async charge(
    appt: { id: string; studentId: string; classSessionId: string },
    packageId: string,
    academyId: string,
  ) {
    if (await appointmentRepository.debit(appt.id, packageId))
      await this.record(appt.id, {
        academyId,
        classSessionId: appt.classSessionId,
        studentId: appt.studentId,
        type: AppointmentEventType.DEBITED,
        actor: SYSTEM,
      });
  }

  async cancel(
    id: string,
    academyId: string,
    actor: Actor,
    reason: CancelReason = CancelReason.STUDENT,
    note?: string,
  ) {
    const appt = await appointmentRepository.findById(id, academyId);
    if (!appt) throw new AppError("Agendamento não encontrado", 404);

    if (appt.status === "CANCELLED")
      throw new AppError("Agendamento já está cancelado", 409);

    const late = this.isLate(appt);

    // Passou do prazo e o worker ainda não debitou: debita agora, senão este cancelamento sai de graça
    let debited = !!appt.debitedAt;
    if (
      !debited &&
      late &&
      (reason === CancelReason.STUDENT || reason === CancelReason.STAFF)
    ) {
      const pkg = await packageRepository.findForDebit(
        appt.studentId,
        academyId,
        appt.classSession.startAt,
      );
      if (pkg) {
        await this.charge(appt, pkg.id, academyId);
        debited = true;
      }
    }

    // Só existe estorno se o crédito já saiu
    // Antes do prazo devolve, depois o crédito fica
    // Academia cancelou a AULA: devolve sempre. Cancelar só o agendamento só devolve
    // agendamento do modelo antigo (debitado na hora) cancelado antes do prazo
    const refund =
      !!appt.debitedAt &&
      !!appt.studentPackageId &&
      (reason === CancelReason.CLASS_CANCELLED || !late);

    const result = await appointmentRepository.cancel(
      id,
      reason,
      refund ? appt.studentPackageId : null,
    );

    await this.record(id, {
      academyId,
      classSessionId: appt.classSessionId,
      studentId: appt.studentId,
      type: AppointmentEventType.CANCELLED,
      // vazio = nada foi debitado (cancelou sem custo), true/false = havia debito e foi/não foi estornado
      creditRefunded: debited ? refund : undefined,
      note,
      actor,
    });

    return { ...result, creditUsed: debited && !refund };
  }

  async reschedule(
    id: string,
    targetSessionId: string,
    academyId: string,
    actor: Actor,
  ) {
    const old = await appointmentRepository.findById(id, academyId);
    if (!old) throw new AppError("Agendamento não encontrado", 404);
    if (old.status === "CANCELLED" || old.status === "RESCHEDULED")
      throw new AppError("Este agendamento não pode ser remarcado", 409);

    const target = await sessionRepository.findById(targetSessionId, academyId);
    if (!target) throw new AppError("Aula de destino não encontrada", 404);
    if (target.status !== "OPEN")
      throw new AppError("Aula de destino não está aberta", 409);

    if (target._count.appointments >= target.capacity)
      throw new AppError(
        "A aula de destino já atingiu a capacidade máxima",
        409,
      );

    const duplicate = await appointmentRepository.findActiveDuplicate(
      old.studentId,
      targetSessionId,
    );
    if (duplicate)
      throw new AppError("Aluno já está agendado para a aula de destino", 409);

    // Remarcar NÃO consome novo crédito - carrega o mesmo pacote
    const result = await appointmentRepository.reschedule(id, {
      academyId,
      studentId: old.studentId,
      classSessionId: targetSessionId,
      studentPackageId: old.studentPackageId,
      debitedAt: old.debitedAt, // remarcar não cobra de novo: leva o débito (se já houve)
    });

    await this.record(id, {
      academyId,
      classSessionId: old.classSessionId,
      studentId: old.studentId,
      type: AppointmentEventType.RESCHEDULED,
      note: "Remarcada para outra aula",
      actor,
    });

    return result;
  }

  async setAttendance(
    id: string,
    attendance: AttendanceStatus,
    academyId: string,
    userId: string,
  ) {
    const appt = await appointmentRepository.findById(id, academyId);
    if (!appt) throw new AppError("Agendamento não encontrado", 404);

    if (appt.status === "CANCELLED" || appt.status === "RESCHEDULED")
      throw new AppError("Agendemento não está ativo", 409);

    const start = appt.classSession.startAt.getTime();
    const windowStart = start - ATTENDANCE_WINDOW_MIN * 60_000;
    const windowEnd =
      start +
      appt.classSession.durationMin * 60_000 +
      ATTENDANCE_WINDOW_MIN * 60_000;
    const now = Date.now();

    // Só permite registrar presença durante horario da aula
    if (now < windowStart || now > windowEnd)
      throw new AppError(
        "Presença só pode ser registrada na janela da aula (30min)",
        409,
      );

    const result = await appointmentRepository.setAttendance(
      id,
      attendance,
      userId,
    );

    const map: Partial<Record<AttendanceStatus, AppointmentEventType>> = {
      PRESENT: AppointmentEventType.PRESENT,
      ABSENT: AppointmentEventType.ABSENT,
      NO_SHOW: AppointmentEventType.NO_SHOW,
    };
    const evType = map[attendance];
    if (evType) {
      await this.record(id, {
        academyId,
        classSessionId: appt.classSessionId,
        studentId: appt.studentId,
        type: evType,
        actor: { type: "STAFF", id: userId },
      });
    }

    return result;
  }

  // Prazo de cancelamento = momento do débito
  private isLate(appt: {
    classSession: { startAt: Date };
    academy: { cancelWindowHours: number };
  }) {
    return (
      Date.now() >=
      appt.classSession.startAt.getTime() -
        appt.academy.cancelWindowHours * 3_600_000
    );
  }

  // Grava o evento de auditoria sem quebrar ação principal
  private async record(
    appointmentId: string,
    e: {
      academyId: string;
      classSessionId: string;
      studentId: string;
      type: AppointmentEventType;
      actor: Actor;
      creditRefunded?: boolean;
      note?: string;
    },
  ) {
    try {
      await eventRepository.record({
        academyId: e.academyId,
        appointmentId,
        classSessionId: e.classSessionId,
        studentId: e.studentId,
        type: e.type,
        actorType: e.actor.type,
        actorId: e.actor.id ?? null,
        creditRefunded: e.creditRefunded ?? null,
        note: e.note ?? e.actor.note ?? null,
      });
    } catch (error) {
      console.error("Falha ao gravar evento de auditoria: ", error);
    }
  }

  private async release(
    id: string,
    studentId: string,
    academyId: string,
    actor: Actor,
    newStartAt: Date,
  ) {
    const appt = await appointmentRepository.findById(id, academyId);
    const pending = appt?.status === "BOOKED" || appt?.status === "CONFIRMED";
    if (!appt || appt.studentId !== studentId || appt.debitedAt || !pending)
      throw new AppError(
        "A reserva escolhida para liberar o crédito é inválida",
        409,
      );
    if (this.isLate(appt))
      throw new AppError(
        "O prazo para cancelar essa reserva já passou. Escolha outra.",
        409,
      );

    await this.cancel(
      id,
      academyId,
      actor,
      CancelReason.CREDIT_USED,
      `Crédito usado na aula de ${formatClassTime(newStartAt)}`,
    );
  }
}
