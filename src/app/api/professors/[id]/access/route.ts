import { ProfessorController } from "@/server/controllers/ProfessorController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";
import { Role } from "@prisma/client";

const controller = new ProfessorController();
type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Context) {
  const { error, academyId } = await authorizeRequest(req, [
    Role.ADMIN,
    Role.GESTOR,
  ]);
  if (error) return error;
  const { id } = await params;
  return controller.createAccess(req, id, academyId!);
}
