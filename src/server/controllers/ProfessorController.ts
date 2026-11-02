import { AppError, handleError } from "@/lib/errors";
import {
  professorAccessSchema,
  professorSchema,
  professorUpdateSchema,
  ProfessorUpdateSchema,
} from "@/schemas/professor.schema";
import { ProfessorService } from "@/server/services/ProfessorService";
import { NextResponse } from "next/server";

const professorService = new ProfessorService();

export class ProfessorController {
  async store(req: Request, academyId: string) {
    try {
      const body = await req.json();

      const parsed = professorSchema.safeParse(body);

      if (!parsed.success) {
        throw new AppError(
          "Dados inválidos: " + parsed.error.issues[0].message,
          400,
        );
      }

      const result = await professorService.create(parsed.data, academyId);
      return NextResponse.json(result, { status: 201 });
    } catch (error) {
      return handleError(error);
    }
  }

  // namesOnly: professor logado só precisa dos nomes para escolher nas aulas, não do CPF dos colegas
  async index(academyId: string, includeInactive = false, namesOnly = false) {
    try {
      const professors = await professorService.list(
        academyId,
        includeInactive,
      );
      return NextResponse.json(
        namesOnly
          ? professors.map(({ id, name, active }) => ({ id, name, active }))
          : professors,
        { status: 200 },
      );
    } catch (error) {
      return handleError(error);
    }
  }

  async createAccess(req: Request, id: string, academyId: string) {
    try {
      const parsed = professorAccessSchema.safeParse(await req.json());

      if (!parsed.success) {
        throw new AppError(
          "Dados inválidos: " + parsed.error.issues[0].message,
          400,
        );
      }

      await professorService.createAccess(id, parsed.data, academyId);
      return NextResponse.json({ ok: true }, { status: 201 });
    } catch (error) {
      return handleError(error);
    }
  }

  async show(id: string, academyId: string) {
    try {
      const professor = await professorService.getById(id, academyId);
      return NextResponse.json(professor, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  async update(req: Request, id: string, academyId: string) {
    try {
      const body = await req.json();
      const parsed = professorUpdateSchema.safeParse(body);
      if (!parsed.success)
        throw new AppError(
          "Dados inválidos: " + parsed.error.issues[0].message,
          400,
        );

      const result = await professorService.update(id, parsed.data, academyId);
      return NextResponse.json(result, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  async delete(id: string, academyId: string) {
    try {
      await professorService.delete(id, academyId);
      return NextResponse.json(
        { message: "Professor removido" },
        { status: 200 },
      );
    } catch (error) {
      return handleError(error);
    }
  }

  async remove(id: string, academyId: string) {
    try {
      await professorService.remove(id, academyId);
      return NextResponse.json(
        { message: "Professor excluído" },
        { status: 200 },
      );
    } catch (error) {
      return handleError(error);
    }
  }
}
