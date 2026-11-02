import { brDateToIso, isBirthDate, onlyDigits } from "@/lib/format";
import z from "zod";

// Campos de formulário: a tela mostra a máscara e daqui sai o que a API e o banco esperam
export const cpfField = z
  .string()
  .transform(onlyDigits)
  .pipe(z.string().regex(/^\d{11}$/, "CPF deve ter 11 dígitos"));

export const phoneField = z
  .string()
  .transform(onlyDigits)
  .pipe(z.string().regex(/^\d{10,11}$/, "Informe o DDD e o número"));

// "20/05/1995" vira "1995-05-20"; vazio vira undefined (nascimento é opcional)
export const birthDateField = z
  .string()
  .optional()
  .refine((v) => {
    if (!v) return true;
    const iso = brDateToIso(v);
    return !!iso && isBirthDate(iso);
  }, "Data de nascimento inválida")
  .transform((v) => (v ? (brDateToIso(v) as string) : undefined));
