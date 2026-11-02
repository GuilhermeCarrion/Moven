import { PlanController } from "@/server/controllers/PlanController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";
import { Role } from "@prisma/client";

const planController = new PlanController();

type Context = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Context) {
  const { error, academyId } = await authorizeRequest(req, [
    Role.ADMIN,
    Role.GESTOR,
  ]);
  if (error) return error;

  const { id } = await params;
  return await planController.show(id, academyId as string);
}

export async function PATCH(req: Request, { params }: Context) {
  const { error, academyId } = await authorizeRequest(req, [
    Role.ADMIN,
    Role.GESTOR,
  ]);
  if (error) return error;

  const { id } = await params;
  return await planController.update(req, id, academyId as string);
}
export async function DELETE(req: Request, { params }: Context) {
  const { error, academyId } = await authorizeRequest(req, [
    Role.ADMIN,
    Role.GESTOR,
  ]);
  if (error) return error;

  const { id } = await params;
  // ?permanent=1: exclusão definitiva (só desativado e nunca vendido); sem ele, desativa
  return new URL(req.url).searchParams.has("permanent")
    ? planController.remove(id, academyId as string)
    : planController.deactivate(id, academyId as string);
}
