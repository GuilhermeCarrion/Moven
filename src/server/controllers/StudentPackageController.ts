import { AppError, handleError } from "@/lib/errors";
import { StudentPackageService } from "../services/StudentPackageService";
import {
  packageAdjustSchema,
  studentPackageSchema,
} from "@/schemas/studentPackage.schema";
import { NextResponse } from "next/server";

const service = new StudentPackageService();

export class StudentPackageController {
  async store(req: Request, academyId: string, userId: string) {
    try {
      const body = await req.json();
      const parsed = studentPackageSchema.safeParse(body);
      if (!parsed.success)
        throw new AppError(
          "Dados inválidos: " + parsed.error.issues[0].message,
          400,
        );

      const result = await service.assign(parsed.data, academyId, userId);
      return NextResponse.json(result, { status: 201 });
    } catch (error) {
      return handleError(error);
    }
  }

  async adjust(req: Request, id: string, academyId: string, userId: string) {
    try {
      const parsed = packageAdjustSchema.safeParse(await req.json());
      if (!parsed.success)
        throw new AppError(
          "Dados inválidos: " + parsed.error.issues[0].message,
          400,
        );

      const result = await service.adjust(id, parsed.data, academyId, userId);
      return NextResponse.json(result, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  async index(studentId: string, academyId: string, withPrice: boolean) {
    try {
      const packages = await service.listByStudent(studentId, academyId, withPrice);
      return NextResponse.json(packages, { status: 200 });
    } catch (error) {
      return handleError(error);
    }
  }

  async history(studentId: string, academyId: string) {
    try {
      return NextResponse.json(await service.history(studentId, academyId));
    } catch (error) {
      return handleError(error);
    }
  }

  async delete(id: string, academyId: string, userId: string) {
    try {
      await service.cancel(id, academyId, userId);
      return NextResponse.json(
        { message: "Pacote cancelado" },
        { status: 200 },
      );
    } catch (error) {
      return handleError(error);
    }
  }
}
