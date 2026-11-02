import { AppError, handleError } from "@/lib/errors";
import { currentMonth } from "@/lib/schedule";
import { NextResponse } from "next/server";
import z from "zod";
import { DashboardService } from "../services/DashboardService";

const service = new DashboardService();

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export class DashboardController {
  async index(req: Request, academyId: string, financial: boolean) {
    try {
      const month = new URL(req.url).searchParams.get("month") ?? currentMonth();
      if (!monthSchema.safeParse(month).success)
        throw new AppError("Mês inválido", 400);

      return NextResponse.json(await service.get(academyId, month, financial), {
        status: 200,
      });
    } catch (error) {
      return handleError(error);
    }
  }
}
