import { ClassSessionController } from "@/server/controllers/ClassSessionController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";
import { Role } from "@prisma/client";

const controller = new ClassSessionController();
type Context = { params: Promise<{ id: string }> };
const STAFF = [Role.ADMIN, Role.GESTOR, Role.PROFESSOR];

export async function PATCH(req: Request, { params }: Context) {
  const { error, academyId } = await authorizeRequest(req, STAFF);
  if (error) return error;
  const { id } = await params;
  return controller.update(req, id, academyId!);
}

// Cancela a aula: ela fica no histórico, nada é apagado
export async function DELETE(req: Request, { params }: Context) {
  const { error, academyId, userId } = await authorizeRequest(req, STAFF);
  if (error) return error;
  const { id } = await params;
  return controller.cancel(id, academyId!, userId!);
}
