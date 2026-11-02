import z from "zod";

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido (HH:MM)");
const weekday = z.number().int().min(0).max(6);

export const settingsSchema = z.object({
  cancelWindowHours: z.number().int().min(0).max(48),
});

export const templateSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome"),
    durationMin: z.number().int().min(10).max(240),
    capacity: z.number().int().positive("Capacidade inválida"),
    minCapacity: z.number().int().positive(),
  })
  .refine((d) => d.minCapacity <= d.capacity, {
    message: "O mínimo não pode passar da capacidade",
    path: ["minCapacity"],
  });

export const slotSchema = z.object({
  // o mesmo horário em vários dias de uma vez; dia repetido é ignorado
  weekdays: z
    .array(weekday)
    .min(1, "Marque pelo menos um dia")
    .transform((days) => [...new Set(days)]),
  time,
  professorId: z.string().uuid("Selecione um professor"),
  templateId: z.string().uuid("Selecione um template"),
  restricted: z.boolean().optional(),
});

export const slotUpdateSchema = z
  .object({
    active: z.boolean(),
    professorId: z.string().uuid(),
    templateId: z.string().uuid(),
    weekday,
    time,
    restricted: z.boolean(),
  })
  .partial();
