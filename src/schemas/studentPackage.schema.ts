import { isRealDate } from "@/lib/format";
import z from "zod";

// Datas do pacote chegam como "AAAA-MM-DD": o dia, no fuso da academia
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
  .refine(isRealDate, "Data inválida");

const packageFields = z.object({
  startedAt: day, // data da compra
  expiresAt: day, // último dia em que o pacote vale
  creditsRemaining: z
    .number()
    .int("Créditos devem ser um número inteiro")
    .min(0, "Créditos não podem ser negativos")
    .max(999, "Créditos inválidos"),
  price: z.number().nonnegative("Valor inválido").max(99_999, "Valor inválido"),
});

// Atribuir: o que não vier sai do plano
export const studentPackageSchema = packageFields.partial().extend({
  studentId: z.string().uuid("Aluno inválido"),
  planId: z.string().uuid("Plano inválido"),
});

// Ajustar: a tela manda tudo, mais o updatedAt que ela leu (se mudou no meio, recusa)
export const packageAdjustSchema = packageFields.extend({
  planId: z.string().uuid("Plano inválido"),
  updatedAt: z.string().datetime("Pacote desatualizado"),
});

export type StudentPackageSchema = z.infer<typeof studentPackageSchema>;
export type PackageAdjustSchema = z.infer<typeof packageAdjustSchema>;
