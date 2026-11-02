import { ProfessorSchema } from "@/schemas/professor.schema";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";

export class ProfessorRepository {
  async create(data: ProfessorSchema & { academyId: string }) {
    return await prisma.professor.create({ data });
  }

  // Inclui inativos: o CPF é único na academia mesmo depois de inativar
  async findByCpf(cpf: string, academyId: string) {
    return await prisma.professor.findFirst({
      where: { cpf, academyId },
    });
  }

  async findAll(academyId: string, includeInactive = false) {
    return await prisma.professor.findMany({
      where: { academyId, ...(includeInactive ? {} : { deletedAt: null }) },
      include: { user: { select: { id: true, email: true, active: true } } },
      orderBy: { name: "asc" },
    });
  }

  async findById(id: string, academyId: string, includeInactive = false) {
    return await prisma.professor.findUnique({
      where: { id, academyId, ...(includeInactive ? {} : { deletedAt: null }) },
    });
  }

  async update(
    id: string,
    data: Partial<ProfessorSchema> & {
      active?: boolean;
      deletedAt?: Date | null;
    },
  ) {
    return await prisma.professor.update({
      where: { id },
      data,
    });
  }

  // Uma instrução só: o login nasce já vinculado ao professor
  async createAccess(
    id: string,
    user: {
      name: string;
      email: string;
      password: string;
      role: Role;
      academyId: string;
    },
  ) {
    return await prisma.professor.update({
      where: { id },
      data: { user: { create: user } },
      select: { id: true },
    });
  }

  async softDelete(id: string) {
    return await prisma.professor.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });
  }

  // Conta aulas futuras ainda abertas deste professor (bloqueia inativação)
  async countFutureClasses(professorId: string, academyId: string) {
    return await prisma.classSession.count({
      where: {
        professorId,
        academyId,
        status: "OPEN",
        startAt: { gt: new Date() },
      },
    });
  }

  // Histórico que impede a exclusão definitiva: aulas dadas ou horário na grade
  async countHistory(id: string) {
    const { _count } = await prisma.professor.findUniqueOrThrow({
      where: { id },
      select: {
        _count: { select: { classSession: true, scheduleSlots: true } },
      },
    });
    return _count.classSession + _count.scheduleSlots;
  }

  async delete(id: string) {
    return await prisma.professor.delete({ where: { id } });
  }
}
