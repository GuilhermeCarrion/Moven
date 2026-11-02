import {
  ProfessorAccessSchema,
  ProfessorSchema,
  ProfessorUpdateSchema,
} from "@/schemas/professor.schema";
import { ProfessorRepository } from "../repositories/ProfessorRepository";
import { SessionRepository } from "../repositories/SessionRepository";
import { UserRepository } from "../repositories/UserRepository";
import { AppError } from "@/lib/errors";
import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const repository = new ProfessorRepository();
const users = new UserRepository();
const sessions = new SessionRepository();

export class ProfessorService {
  async create(data: ProfessorSchema, academyId: string) {
    const professorExists = await repository.findByCpf(data.cpf, academyId);

    if (professorExists)
      throw new AppError(
        professorExists.active
          ? "Já existe um professor com este CPF cadastrado nesta unidade"
          : "Este CPF é de um professor inativo. Reative-o na lista de professores.",
        409,
      );

    return await repository.create({ ...data, academyId });
  }

  async list(academyId: string, includeInactive = false) {
    return await repository.findAll(academyId, includeInactive);
  }

  async getById(id: string, academyId: string) {
    const professor = await repository.findById(id, academyId);
    if (!professor) throw new AppError("Professor não encontrado", 404);
    return professor;
  }

  async update(id: string, data: ProfessorUpdateSchema, academyId: string) {
    // inativos também: dá pra editar e reativar quem está na lista de inativos
    const reactivating = data.active === true;
    const professor = await repository.findById(id, academyId, true);
    if (!professor) throw new AppError("Professor não encontrado", 404);

    if (data.cpf && data.cpf !== professor.cpf) {
      const exist = await repository.findByCpf(data.cpf, academyId);
      if (exist)
        throw new AppError(
          "Já existe um professor com este CPF nesta unidade",
          409,
        );
    }

    const updated = await repository.update(
      id,
      reactivating ? { ...data, deletedAt: null } : data,
    );

    // O login acompanha o professor: mesmo nome, e reativar devolve o acesso
    if (professor.userId)
      await users.update(professor.userId, {
        name: data.name,
        active: reactivating ? true : undefined,
      });

    return updated;
  }

  // Login do professor, criado pela academia. Sem recuperação: se esquecer, ela define outra senha
  async createAccess(
    id: string,
    data: ProfessorAccessSchema,
    academyId: string,
  ) {
    const professor = await repository.findById(id, academyId);
    if (!professor) throw new AppError("Professor não encontrado", 404);
    if (professor.userId)
      throw new AppError("Este professor já tem acesso ao painel", 409);
    if (await users.findByEmail(data.email))
      throw new AppError("Já existe um usuário com esse e-mail", 409);

    await repository.createAccess(id, {
      name: professor.name,
      email: data.email,
      password: await bcrypt.hash(data.password, 10),
      role: Role.PROFESSOR,
      academyId,
    });
  }

  async delete(id: string, academyId: string) {
    const professor = await repository.findById(id, academyId);

    if (!professor) throw new AppError("Professor não encontrado", 404);

    // Não permite inativar se professor possui aulas futuras
    const futuras = await repository.countFutureClasses(id, academyId);
    if (futuras > 0) {
      throw new AppError(
        "Professor tem aulas futuras agendadas. Cancele ou reatribua antes de inativar",
        409,
      );
    }

    const deleted = await repository.softDelete(id);

    // Inativar o professor corta o acesso na hora
    if (professor.userId) {
      await users.update(professor.userId, { active: false });
      await sessions.deleteAllForUser(professor.userId);
    }

    return deleted;
  }

  // Exclusão definitiva: só inativo, sem aula, sem horário na grade e sem login
  async remove(id: string, academyId: string) {
    const professor = await repository.findById(id, academyId, true);
    if (!professor) throw new AppError("Professor não encontrado", 404);
    if (professor.active)
      throw new AppError("Inative o professor antes de excluir.", 409);
    if (professor.userId || (await repository.countHistory(id)))
      throw new AppError(
        "Não é possível excluir: o professor já tem aulas, horários na grade ou acesso ao painel. Ele continua inativo.",
        409,
      );

    await repository.delete(id);
  }
}
