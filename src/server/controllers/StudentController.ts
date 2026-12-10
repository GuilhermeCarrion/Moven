import {
  studentImportSchema,
  studentSchema,
  studentUpdateSchema,
} from "@/schemas/students.schema";
import { StudentService } from "../services/StudentService";
import { StudentAppointmentService } from "../services/StudentAppointmentService";
import { StudentProfileRepository } from "../services/StudentProfileService";
import { NextResponse } from "next/server";
import { AppError, handleError } from "@/lib/errors";

const studentService = new StudentService();
const appointments = new StudentAppointmentService();
const profiles = new StudentProfileRepository();

export class StudentController {
  async store(req: Request, academyId: string) {
    try {
      const body = await req.json();
      const parsed = studentSchema.safeParse(body);

      if (!parsed.success) {
        throw new AppError(
          "Dados inválidos: " + parsed.error.issues[0].message,
          400,
        );
      }

      const result = await studentService.create(parsed.data, academyId);

      return NextResponse.json(result, { status: 201 });
    } catch (error) {
      return handleError(error);
    }
  }

  async importMany(req: Request, academyId: string) {
    try {
      const parsed = studentImportSchema.safeParse(await req.json());
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        // path = [índice, campo]: aponta o aluno que a tela deixou passar
        const who = typeof issue.path[0] === "number" ? `aluno ${issue.path[0] + 1}: ` : "";
        throw new AppError(`Dados inválidos (${who}${issue.message})`, 400);
      }

      const result = await studentService.importMany(parsed.data, academyId);
      return NextResponse.json(result, { status: 201 });
    } catch (error) {
      return handleError(error);
    }
  }

  async index(academyId: string) {
    try {
      const students = await studentService.list(academyId);
      return NextResponse.json(students, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  async show(id: string, academyId: string) {
    try {
      const student = await studentService.getById(id, academyId);
      return NextResponse.json(student, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  // Ficha do aluno no painel: o mesmo histórico, saldo e agenda fixa que ele vê no portal
  async record(id: string, academyId: string) {
    try {
      await studentService.getById(id, academyId); // aluno de outra academia: 404
      const [history, credits, recurrence] = await Promise.all([
        appointments.history(id, academyId),
        profiles.getCredits(id, academyId),
        appointments.getRecurrence(id, academyId),
      ]);
      const fixed = recurrence.slots.filter((s) => recurrence.mine.includes(s.id));
      return NextResponse.json({ history, credits, fixed }, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  async update(req: Request, id: string, academyId: string) {
    try {
      const body = await req.json();
      const parsed = studentUpdateSchema.safeParse(body);

      if (!parsed.success) {
        throw new AppError(
          "Dados inválidos: " + parsed.error.issues[0].message,
          400,
        );
      }

      const result = await studentService.update(id, parsed.data, academyId);
      return NextResponse.json(result, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  // Inativação de aluno (soft-delete) - Preservando Histórico
  async delete(id: string, academyId: string) {
    try {
      await studentService.setActive(id, false, academyId);
      return NextResponse.json({ message: "Aluno Inativado" }, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  async remove(id: string, academyId: string) {
    try {
      await studentService.remove(id, academyId);
      return NextResponse.json({ message: "Aluno excluído" }, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }
}
