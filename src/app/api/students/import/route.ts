import { StudentController } from "@/server/controllers/StudentController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";
import { Role } from "@prisma/client";

const studentController = new StudentController();

// Importação da planilha: a tela manda só as linhas prontas e com aviso
export async function POST(req: Request) {
  const { error, academyId } = await authorizeRequest(req, [
    Role.ADMIN,
    Role.GESTOR,
  ]);
  if (error) return error;

  return studentController.importMany(req, academyId!);
}
