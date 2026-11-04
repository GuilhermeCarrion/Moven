import { StudentController } from "@/server/controllers/StudentController";
import { authorizeRequest } from "@/server/middleware/AuthMiddleware";

const studentController = new StudentController();

type Context = { params: Promise<{ id: string }> };

// Mesmo acesso do GET /students/[id]: quem usa o painel consulta (o professor também)
export async function GET(req: Request, { params }: Context) {
  const { error, academyId } = await authorizeRequest(req);
  if (error) return error;

  const { id } = await params;
  return studentController.record(id, academyId as string);
}
