import { StudentPackageController } from "@/server/controllers/StudentPackageController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";
import { Role } from "@prisma/client";
import { NextResponse } from "next/server";

const controller = new StudentPackageController();

// Histórico de pacotes do aluno (tem valores): só quem gerencia pacotes
export async function GET(req: Request) {
  const { error, academyId } = await authorizeRequest(req, [
    Role.ADMIN,
    Role.GESTOR,
  ]);
  if (error) return error;

  const studentId = new URL(req.url).searchParams.get("studentId");
  if (!studentId)
    return NextResponse.json(
      { error: "Parâmetro studentId é obrigatório" },
      { status: 400 },
    );

  return controller.history(studentId, academyId as string);
}
