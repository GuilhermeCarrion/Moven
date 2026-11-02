import z from "zod";

const fields = z.object({
  name: z.string().trim().min(3, "Nome da aula é obrigatório"),
  professorId: z.string().uuid("Professor inválido"),
  capacity: z.number().int().positive("Capacidade deve ser maior que zero"),
  durationMin: z.number().int().positive().optional(),
  minCapacity: z.number().int().positive().optional(),
  restricted: z.boolean().optional(),
});

const minFits = (d: { capacity: number; minCapacity?: number }) =>
  (d.minCapacity ?? 1) <= d.capacity;
const minTooHigh = {
  message: "O mínimo não pode passar da capacidade",
  path: ["minCapacity"],
};

export const classSessionSchema = fields
  .extend({ startAt: z.string().pipe(z.coerce.date()) })
  .refine(minFits, minTooHigh);

// O horário fica de fora: para mudar, cancela e cria outra aula
export const classSessionUpdateSchema = fields
  .required()
  .refine(minFits, minTooHigh);

export type ClassSessionSchema = z.infer<typeof classSessionSchema>;
export type ClassSessionUpdateSchema = z.infer<typeof classSessionUpdateSchema>;
