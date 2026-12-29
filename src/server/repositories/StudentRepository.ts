import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

// O WhatsApp às vezes manda o celular sem o 9: vale com e sem
export function phoneVariants(phone: string) {
  const variants = [phone];
  if (phone.length === 10)
    variants.push(phone.slice(0, 2) + "9" + phone.slice(2));
  if (phone.length === 11 && phone[2] === "9")
    variants.push(phone.slice(0, 2) + phone.slice(3));
  return variants;
}

export class StudentRepository {
  async create(data: Prisma.StudentUncheckedCreateInput) {
    return await prisma.student.create({ data });
  }

  // CPF que já existe na academia é pulado pelo próprio banco (@@unique academyId+cpf): ninguém é alterado
  async createMany(data: Prisma.StudentCreateManyInput[]) {
    const { count } = await prisma.student.createMany({ data, skipDuplicates: true });
    return count;
  }

  async findByCpf(cpf: string, academyId: string) {
    return await prisma.student.findFirst({
      where: { cpf, academyId },
    });
  }

  // Login do aluno: CPF é o único por academia.
  async findByCpfOnly(cpf: string) {
    return await prisma.student.findFirst({ where: { cpf } });
  }

  async findAll(academyId: string) {
    return await prisma.student.findMany({
      where: { academyId },
      orderBy: { name: "asc" },
      include: {
        // Só o pacote ativo que vence primeiro (o que está sendo consumido)
        studentPackages: {
          where: { status: "ACTIVE" },
          orderBy: { expiresAt: "asc" },
          take: 1,
          select: { creditsRemaining: true, expiresAt: true },
        },
      },
    });
  }

  async findById(id: string, academyId: string) {
    return await prisma.student.findFirst({
      where: { id, academyId },
    });
  }

  async findByPhone(phone: string, academyId: string) {
    return await prisma.student.findFirst({
      where: { academyId, phone: { in: phoneVariants(phone) } },
    });
  }

  async findProfile(id: string, academyId: string) {
    return await prisma.student.findFirst({
      where: { id, academyId },
      include: {
        studentPackages: {
          where: { status: "ACTIVE" },
          orderBy: { expiresAt: "asc" },
          take: 1,
          select: {
            creditsRemaining: true,
            creditsTotal: true,
            expiresAt: true,
            status: true,
            plan: { select: { name: true } },
          },
        },
      },
    });
  }

  async update(id: string, data: Prisma.StudentUpdateInput) {
    return await prisma.student.update({
      where: { id },
      data,
    });
  }

  // Historico que impede a exclusão definitiva
  async countHistory(id: string) {
    const { _count } = await prisma.student.findUniqueOrThrow({
      where: { id },
      select: {
        _count: { select: { studentPackages: true, appointments: true } },
      },
    });
    return _count.studentPackages + _count.appointments;
  }

  // A agenda fixa é configurações, não historico: sai junto. As conversas do inbox ficam (SetNull no schema)
  async delete(id: string) {
    await prisma.$transaction([
      prisma.recurrence.deleteMany({ where: { studentId: id } }),
      prisma.student.delete({ where: { id } }),
    ]);
  }
}
