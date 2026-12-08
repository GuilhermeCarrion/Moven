import {
  PackageAdjustSchema,
  StudentPackageSchema,
} from "@/schemas/studentPackage.schema";
import { PlanRepository } from "../repositories/PlanRepository";
import { StudentPackageRepository } from "../repositories/StudentPackageRepository";
import { StudentRepository } from "../repositories/StudentRepository";
import { UserRepository } from "../repositories/UserRepository";
import { AppError } from "@/lib/errors";
import { PackageOrigin, Prisma, StudentPackageStatus } from "@prisma/client";
import { JobService } from "./JobService";
import { AcademyReposistory } from "../repositories/AcademyRepository";
import { addDays, dayEnd, dayStart, isoDay } from "@/lib/schedule";
import { RecurrenceService } from "./RecurrenceService";

const repository = new StudentPackageRepository();
const planRepository = new PlanRepository();
const studentRepository = new StudentRepository();
const users = new UserRepository();
const jobService = new JobService();
const recurrenceService = new RecurrenceService();
const academies = new AcademyReposistory();

type PackageView = {
  plan: { name: string } | null;
  creditsRemaining: number;
  creditsTotal: number;
  startedAt: Date;
  expiresAt: Date;
  price: Prisma.Decimal | number | string;
  status: StudentPackageStatus;
};

// O "antes" e o "depois" do histórico, em datas do dia (como a tela mostra)
const snapshot = (p: PackageView) => ({
  plan: p.plan?.name ?? null,
  creditsRemaining: p.creditsRemaining,
  creditsTotal: p.creditsTotal,
  startedAt: isoDay(p.startedAt),
  expiresAt: isoDay(p.expiresAt),
  price: Number(p.price).toFixed(2),
  status: p.status,
});

// Status que os números pedem. Cancelado só sai pelo botão Cancelar
const statusFor = (credits: number, expiresAt: Date, now = new Date()) =>
  credits <= 0
    ? StudentPackageStatus.DEPLETED
    : expiresAt < now
      ? StudentPackageStatus.EXPIRED
      : StudentPackageStatus.ACTIVE;

function checkDates(startedAt: string, expiresAt: string) {
  if (startedAt > isoDay())
    throw new AppError("A data da compra não pode ser no futuro", 400);
  if (expiresAt < startedAt)
    throw new AppError("A validade não pode ser antes da data da compra", 400);
}

export class StudentPackageService {
  // Nome de quem fez, guardado no histórico
  private async actor(userId: string) {
    const user = await users.findById(userId);
    return { actorId: userId, actorName: user?.name ?? null };
  }

  private async warnExpiry(
    pkg: { id: string; academyId: string; expiresAt: Date },
    student: { phone: string; name: string },
  ) {
    try {
      const settings = (await academies.getSettings(pkg.academyId))!;
      await jobService.schedulePlanExpiry(
        {
          academyId: pkg.academyId,
          packageId: pkg.id,
          expiresAt: pkg.expiresAt,
          to: "55" + student.phone,
          studentName: student.name,
        },
        settings,
      );
    } catch (e) {
      console.error("Falha ao agendar aviso de vencimento: ", e);
    }
  }

  // Mais crédito ou validade pode cobrir datas da agenda fixa que estavam sem reserva
  private async fillRecurrence(studentId: string, academyId: string) {
    try {
      await recurrenceService.generateForStudent(studentId, academyId);
    } catch (e) {
      console.error("[recorrencia] falha ao gerar após mudar pacote:", e);
    }
  }

  // Atribui um plano ao aluno. O que a tela não mandar sai do plano (créditos, validade e valor)
  async assign(data: StudentPackageSchema, academyId: string, userId: string) {
    const student = await studentRepository.findById(data.studentId, academyId);
    if (!student) throw new AppError("Aluno não encontrado", 404);
    if (!student.active)
      throw new AppError(
        "Não é possível atribuir pacote a um aluno inativo",
        409,
      );

    const plan = await planRepository.findById(data.planId, academyId);
    if (!plan) throw new AppError("Plano não encontrado", 404);
    if (!plan.active) throw new AppError("Este plano está inativo", 409);

    if (plan.isTrial) {
      const usedTrial = await repository.findTrialByStudent(
        data.studentId,
        academyId,
      );
      if (usedTrial)
        throw new AppError("Este aluno já utilizou a aula experimental", 409);
    }

    const startedOn = data.startedAt ?? isoDay();
    const expiresOn = data.expiresAt ?? addDays(startedOn, plan.validityDays);
    const credits = data.creditsRemaining ?? plan.credits;
    checkDates(startedOn, expiresOn);
    // Lançar pacote já vencido quase sempre é data digitada errada
    if (expiresOn < isoDay())
      throw new AppError("A validade já passou. Confira a data.", 400);

    // Origem: quem já teve pacote renova; o 1º de aluno importado é importação
    const origin = (await repository.countByStudent(student.id, academyId))
      ? PackageOrigin.RENEWAL
      : student.importedAt
        ? PackageOrigin.IMPORT
        : PackageOrigin.SALE;

    const values = {
      creditsTotal: Math.max(plan.credits, credits),
      creditsRemaining: credits,
      startedAt: dayStart(startedOn),
      expiresAt: dayEnd(expiresOn),
      price: data.price ?? plan.price,
    };
    const status = statusFor(credits, values.expiresAt);

    const pkg = await repository.create(
      { ...values, academyId, studentId: student.id, planId: plan.id, status },
      {
        origin,
        ...(await this.actor(userId)),
        after: snapshot({ ...values, status, plan }),
      },
    );

    if (!plan.isTrial && status === StudentPackageStatus.ACTIVE)
      await this.warnExpiry(pkg, student);
    await this.fillRecurrence(student.id, academyId);
    return pkg;
  }

  // Corrige um pacote. updatedAt é o que a tela leu: se mudou no meio (ex.: aula debitada), recusa
  async adjust(
    id: string,
    data: PackageAdjustSchema,
    academyId: string,
    userId: string,
  ) {
    const pkg = await repository.findById(id, academyId);
    if (!pkg) throw new AppError("Pacote não encontrado", 404);
    if (pkg.status === StudentPackageStatus.CANCELLED)
      throw new AppError("Pacote cancelado não pode ser ajustado", 409);

    const planChanged = data.planId !== pkg.planId;
    const plan = await planRepository.findById(data.planId, academyId);
    if (!plan) throw new AppError("Plano não encontrado", 404);
    if (planChanged && !plan.active)
      throw new AppError("Este plano está inativo", 409);
    if (planChanged && plan.isTrial) {
      const usedTrial = await repository.findTrialByStudent(
        pkg.studentId,
        academyId,
        pkg.id,
      );
      if (usedTrial)
        throw new AppError("Este aluno já utilizou a aula experimental", 409);
    }

    checkDates(data.startedAt, data.expiresAt);

    // Dia igual mantém o horário gravado: ajustar o valor não mexe na validade de um pacote antigo
    const keepDay = (current: Date, day: string, toDate: (d: string) => Date) =>
      isoDay(current) === day ? current : toDate(day);
    const values = {
      planId: plan.id,
      creditsTotal: Math.max(
        planChanged ? plan.credits : pkg.creditsTotal,
        data.creditsRemaining,
      ),
      creditsRemaining: data.creditsRemaining,
      startedAt: keepDay(pkg.startedAt, data.startedAt, dayStart),
      expiresAt: keepDay(pkg.expiresAt, data.expiresAt, dayEnd),
      price: data.price,
    };
    const status = statusFor(values.creditsRemaining, values.expiresAt);

    const before = snapshot(pkg);
    const after = snapshot({ ...values, status, plan });
    if (JSON.stringify(before) === JSON.stringify(after)) return pkg; // nada mudou: não polui o histórico

    const actor = await this.actor(userId);
    const saved = await repository.adjust(
      id,
      academyId,
      new Date(data.updatedAt),
      { ...values, status },
      { origin: PackageOrigin.ADJUST, ...actor, before, after },
    );
    if (!saved)
      throw new AppError(
        "Este pacote mudou enquanto você editava (uma aula pode ter sido debitada). Confira os dados e tente de novo.",
        409,
      );

    if (
      +values.expiresAt !== +pkg.expiresAt &&
      !plan.isTrial &&
      status === StudentPackageStatus.ACTIVE
    ) {
      const student = (await studentRepository.findById(pkg.studentId, academyId))!;
      await this.warnExpiry(saved, student);
    }
    await this.fillRecurrence(pkg.studentId, academyId);
    return saved;
  }

  // Função recursiva para validar expiração do plano - provisório até automação cron
  async listByStudent(studentId: string, academyId: string, withPrice: boolean) {
    await repository.expireStale(academyId);
    return await repository.listByStudent(studentId, academyId, withPrice);
  }

  async history(studentId: string, academyId: string) {
    return await repository.listEvents(studentId, academyId);
  }

  async cancel(id: string, academyId: string, userId: string) {
    const pkg = await repository.findById(id, academyId);
    if (!pkg) throw new AppError("Pacote não encontrado", 404);
    if (pkg.status === StudentPackageStatus.CANCELLED) return pkg;

    const before = snapshot(pkg);
    return await repository.cancel(id, academyId, {
      origin: PackageOrigin.CANCEL,
      ...(await this.actor(userId)),
      before,
      after: { ...before, status: StudentPackageStatus.CANCELLED },
    });
  }
}
