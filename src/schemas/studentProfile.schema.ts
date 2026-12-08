import z from "zod";
import { WEIGHT_MAX, WEIGHT_MIN } from "./students.schema";

export const studentProfileUpdateSchema = z.object({
  email: z.string().trim().email("Email inválido").optional().or(z.literal("")),
  heightCm: z
    .number()
    .int()
    .min(140, "A altura mínima para a prática é de 140cm")
    .max(250, "Altura inválida"),
  weightKg: z
    .number()
    .min(WEIGHT_MIN, `O peso mínimo para a prática é de ${WEIGHT_MIN} kg`)
    .max(WEIGHT_MAX, `O peso máximo para a prática é de ${WEIGHT_MAX} kg`),
});

export type StudentProfileUpdateSchema = z.infer<
  typeof studentProfileUpdateSchema
>;
