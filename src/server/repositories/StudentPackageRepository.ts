import { prisma } from "@/lib/prisma";
import { PackageOrigin, Prisma, StudentPackageStatus } from "@prisma/client";

type CreateStudentPackageData = {
  academyId: string;
  studentId: string;
  planId: string;
  price: Prisma.Decimal | number;
  creditsTotal: number;
  creditsRemaining: number;
  startedAt: Date;
  expiresAt: Date;
  status: StudentPackageStatus;
};

// O que vai para o log, além do pacote e da academia (que o repositório já sabe)
export type PackageEventData = {
  origin: PackageOrigin;
  actorId: string | null;
  actorName: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
};

const withPlan = { plan: { select: { name: true } } } as const;

export class StudentPackageRepository {
  // Pacote e log na mesma transação: não existe pacote sem registro de quem lançou
  async create(data: CreateStudentPackageData, event: PackageEventData) {
    return await prisma.$transaction(async (tx) => {
      const pkg = await tx.studentPackage.create({ data, include: withPlan });
      await tx.packageEvent.create({
        data: {
          ...event,
          academyId: pkg.academyId,
          packageId: pkg.id,
          studentId: pkg.studentId,
        },
      });
      return pkg;
    });
  }

  async findById(id: string, academyId: string) {
    return await prisma.studentPackage.findFirst({
      where: { id, academyId },
      include: withPlan,
    });
  }

  // Grava só se ninguém mexeu desde que a tela leu (updatedAt igual). null = mudou no meio
  async adjust(
    id: string,
    academyId: string,
    readAt: Date,
    data: Prisma.StudentPackageUncheckedUpdateManyInput,
    event: PackageEventData,
  ) {
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.studentPackage.updateMany({
        where: { id, academyId, updatedAt: readAt },
        data,
      });
      if (count === 0) return null;

      const pkg = await tx.studentPackage.findUniqueOrThrow({
        where: { id },
        include: withPlan,
      });
      await tx.packageEvent.create({
        data: { ...event, academyId, packageId: id, studentId: pkg.studentId },
      });
      return pkg;
    });
  }

  async cancel(id: string, academyId: string, event: PackageEventData) {
    return await prisma.$transaction(async (tx) => {
      const pkg = await tx.studentPackage.update({
        where: { id },
        data: { status: StudentPackageStatus.CANCELLED },
      });
      await tx.packageEvent.create({
        data: { ...event, academyId, packageId: id, studentId: pkg.studentId },
      });
      return pkg;
    });
  }

  // O professor também consulta esta lista: o valor só vai para quem gerencia pacotes
  async listByStudent(studentId: string, academyId: string, withPrice: boolean) {
    return await prisma.studentPackage.findMany({
      where: { studentId, academyId },
      orderBy: { createdAt: "desc" },
      include: withPlan,
      omit: { price: !withPrice },
    });
  }

  async listEvents(studentId: string, academyId: string) {
    return await prisma.packageEvent.findMany({
      where: { studentId, academyId },
      orderBy: { createdAt: "desc" },
    });
  }

  // Já teve algum pacote? Decide se o novo é venda ou renovação
  async countByStudent(studentId: string, academyId: string) {
    return await prisma.studentPackage.count({ where: { studentId, academyId } });
  }

  // Aluno já usou algum pacote de plano experimental (fora o que está sendo ajustado)
  async findTrialByStudent(studentId: string, academyId: string, exceptId?: string) {
    return await prisma.studentPackage.findFirst({
      where: {
        studentId,
        academyId,
        plan: { isTrial: true },
        ...(exceptId && { id: { not: exceptId } }),
      },
    });
  }

  // Pacote que paga uma aula: ativo, com crédito e válido NA DATA da aula; o que vence primeiro
  async findForDebit(studentId: string, academyId: string, classDate: Date) {
    return await prisma.studentPackage.findFirst({
      where: {
        studentId,
        academyId,
        status: StudentPackageStatus.ACTIVE,
        creditsRemaining: { gt: 0 },
        expiresAt: { gte: classDate },
      },
      orderBy: { expiresAt: "asc" },
      select: { id: true },
    });
  }

  // Pacotes que ainda podm pagar alguma aula: ativos, com créditos e não vencidos
  async listUsable(studentId: string, academyId: string) {
    return await prisma.studentPackage.findMany({
      where: {
        studentId,
        academyId,
        status: StudentPackageStatus.ACTIVE,
        creditsRemaining: { gt: 0 },
        expiresAt: { gt: new Date() },
      },
      select: { id: true, creditsRemaining: true, expiresAt: true },
    });
  }

  async update(id: string, data: Prisma.StudentPackageUpdateInput) {
    return await prisma.studentPackage.update({ where: { id }, data });
  }

  // Marca como EXPIRED os pacotes vencidos que ainda estão ACTIVE.
  async expireStale(academyId: string) {
    return await prisma.studentPackage.updateMany({
      where: {
        academyId,
        status: StudentPackageStatus.ACTIVE,
        expiresAt: { lt: new Date() },
      },
      data: { status: StudentPackageStatus.EXPIRED },
    });
  }
}
