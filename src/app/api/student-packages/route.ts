import { StudentPackageController } from "@/server/controllers/StudentPackageController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";
import { Role } from "@prisma/client";
import { NextResponse } from "next/server";

const controller = new StudentPackageController();

export async function POST(req: Request) {
  const { error, academyId, userId } = await authorizeRequest(req, [
    Role.ADMIN,
    Role.GESTOR,
  ]);
  if (error) return error;
  return controller.store(req, academyId as string, userId as string);
}

export async function GET(req: Request) {
  const { error, academyId, role } = await authorizeRequest(req);
  if (error) return error;

  const studentId = new URL(req.url).searchParams.get("studentId");
  if (!studentId)
    return NextResponse.json(
      { error: "Parâmetro studentId é obrigatório" },
      { status: 400 },
    );

  // O valor do pacote é de quem gerencia: o professor só consulta créditos e validade
  return controller.index(studentId, academyId as string, role !== Role.PROFESSOR);
}
