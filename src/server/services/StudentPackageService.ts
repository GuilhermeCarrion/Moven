import { StudentPackageSchema } from "@/schemas/studentPackage.schema";
import { PlanRepository } from "../repositories/PlanRepository";
import { StudentPackageRepository } from "../repositories/StudentPackageRepository";
import { StudentRepository } from "../repositories/StudentRepository";
import { AppError } from "@/lib/errors";
import { JobType, StudentPackageStatus } from "@prisma/client";
import { JobService, planExpiryTarget } from "./JobService";
import { AcademyReposistory } from "../repositories/AcademyRepository";
import { dispatchAt } from "@/lib/schedule";
import { RecurrenceService } from "./RecurrenceService";

const repository = new StudentPackageRepository();
const planRepository = new PlanRepository();
const studentRepository = new StudentRepository();
const jobService = new JobService();
const recurrenceService = new RecurrenceService();
const academies = new AcademyReposistory();

export class StudentPackageService {
  // Atribui um plano a um aluno, DERIVANDO créditos e validade do plano.
  async assign(data: StudentPackageSchema, academyId: string) {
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

    const startedAt = data.startedAt ?? new Date();
    const expiresAt = new Date(startedAt);
    expiresAt.setDate(expiresAt.getDate() + plan.validityDays);

    const pkg = await repository.create({
      academyId,
      studentId: data.studentId,
      planId: data.planId,
      price: plan.price,
      creditsTotal: plan.credits,
      creditsRemaining: plan.credits,
      startedAt,
      expiresAt,
    });

    const settings = (await academies.getSettings(academyId))!;
    const warnAt = planExpiryTarget(expiresAt, settings);
    if (!plan.isTrial && warnAt > new Date()) {
      try {
        await jobService.enqueue({
          academyId,
          type: JobType.PLAN_EXPIRY,
          relatedId: pkg.id,
          payload: {
            to: "55" + student.phone,
            studentName: student.name,
          },
          scheduledFor: dispatchAt(warnAt, settings),
        });
      } catch (e) {
        console.error("Falha ao infileirar aviso de vencimento: ", e);
      }
    }

    // Renovação: preenche na hora as datas da recorrência que passaram a ter cobertura
    try {
      await recurrenceService.generateForStudent(data.studentId, academyId);
    } catch (e) {
      console.error("[recorrencia] falha ao gerar após atribuir pacote:", e);
    }

    return pkg;
  }

  // Função recursiva para validar expiração do plano - provisório até automação cron
  async listByStudent(studentId: string, academyId: string) {
    await repository.expireStale(academyId);
    return await repository.listByStudent(studentId, academyId);
  }

  async cancel(id: string, academyId: string) {
    const pkg = await repository.findById(id, academyId);
    if (!pkg) throw new AppError("Pacote não encontrado", 404);

    return await repository.update(id, {
      status: StudentPackageStatus.CANCELLED,
    });
  }
}
