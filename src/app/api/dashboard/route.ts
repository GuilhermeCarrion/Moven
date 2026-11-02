import { DashboardController } from "@/server/controllers/DashboardController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";
import { Role } from "@prisma/client";

const controller = new DashboardController();

export async function GET(req: Request) {
  const { error, academyId, role } = await authorizeRequest(req);
  if (error) return error;

  // Faturamento e pacotes vencendo: só gestores
  return controller.index(req, academyId!, role !== Role.PROFESSOR);
}
