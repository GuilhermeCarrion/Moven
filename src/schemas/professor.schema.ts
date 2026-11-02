import { z } from "zod";

export const professorSchema = z.object({
  name: z.string().trim().min(3, "O nome deve conter no mínimo 3 caracteres"),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10,11}$/, "Telefone deve conter 10 ou 11 dígitos numéricos"),
  cpf: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "CPF deve conter 11 dígitos numéricos"),
});

export type ProfessorSchema = z.infer<typeof professorSchema>;

// active só aceita true (reativar); inativar passa pelo DELETE, que checa aulas futuras
export const professorUpdateSchema = professorSchema
  .partial()
  .extend({ active: z.literal(true).optional() });

export type ProfessorUpdateSchema = z.infer<typeof professorUpdateSchema>;

export const professorAccessSchema = z.object({
  email: z.string().trim().email("Email inválido"),
  password: z.string().min(8, "Senha deve ter no mínimo 8 caracteres"),
});

export type ProfessorAccessSchema = z.infer<typeof professorAccessSchema>;
