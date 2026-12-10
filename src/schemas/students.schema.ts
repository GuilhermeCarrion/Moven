import { isBirthDate } from "@/lib/format";
import z from "zod";

/*
  Regras de negócio: Peso entre 40 e 110 kg, altura minima 140cm.
  Exigidas por segurança na prática de Bungee Fitness. Valem no painel, autocadastro, portal e importação.
*/
export const WEIGHT_MIN = 40;
export const WEIGHT_MAX = 110;

export const studentSchema = z.object({
  name: z.string().trim().min(3, "O nome deve conter no mínimo 3 caracteres"),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10,11}$/, "Telefone deve conter 10 ou 11 dígitos numéricos"),
  cpf: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "CPF deve conter 11 dígitos numéricos"),
  email: z.string().trim().email("Email Invalido").optional().or(z.literal("")),
  // Só AAAA-MM-DD: coerce sozinho leria "05/06/1995" como 6 de maio
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de nascimento inválida")
    .refine(isBirthDate, "Data de nascimento inválida")
    .pipe(z.coerce.date())
    .optional(),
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

// PATCH manda só os campos que mudaram -> Tudo opcional.
export const studentUpdateSchema = studentSchema
  .partial()
  .extend({ active: z.boolean().optional() });

// Importação: a tela já conferiu linha por linha, mas a API valida tudo de novo
export const IMPORT_MAX = 1000;
export const studentImportSchema = z
  .array(studentSchema)
  .min(1, "Nenhum aluno para importar")
  .max(IMPORT_MAX, `Importe no máximo ${IMPORT_MAX} alunos por vez`);

export type StudentSchema = z.infer<typeof studentSchema>;
export type StudentUpdateSchema = z.infer<typeof studentUpdateSchema>;
