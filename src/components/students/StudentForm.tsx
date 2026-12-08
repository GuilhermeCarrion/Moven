import { isoToBrDate, limitNumber, masked, maskCpf, maskPhone } from "@/lib/format";
import { birthDateField, cpfField, phoneField } from "@/schemas/fields";
import { WEIGHT_MAX, WEIGHT_MIN } from "@/schemas/students.schema";
import { Student } from "@/types/models";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import z from "zod";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

/**
 * Schema "de formulários": os inputs entregam STRINGS, então coagimos p/ números
 * e mantemos a data como string. As regras espelham o studentSchema do backend,
 * que continua sendo a validação autoritativa.
 */
const formSchema = z.object({
  name: z.string().trim().min(3, "Mínimo 3 caracteres"),
  phone: phoneField,
  cpf: cpfField,
  email: z.string().trim().email("Email inválido").optional().or(z.literal("")),
  birthDate: birthDateField,
  heightCm: z.coerce
    .number()
    .int()
    .min(140, "Altura mínima de 140 cm")
    .max(250, "Altura inválida"),
  weightKg: z.coerce
    .number()
    .min(WEIGHT_MIN, `Peso mínimo de ${WEIGHT_MIN} kg`)
    .max(WEIGHT_MAX, `Peso máximo de ${WEIGHT_MAX} kg`),
});

// Autocadastro: é com a data que o aluno entra no portal
const selfSignupSchema = formSchema.extend({
  birthDate: birthDateField.refine(
    Boolean,
    "Informe a data: você vai usar para entrar no portal",
  ),
});

interface StudentFormProps {
  student?: Student;
  onSubmit: (data: Record<string, unknown>) => void;
  // os botões ficam no rodapé do Modal e enviam este form via atributo `form={formId}`
  formId?: string;
  requireBirthDate?: boolean;
}

export function StudentForm({
  student,
  onSubmit,
  formId = "student-form",
  requireBirthDate = false,
}: StudentFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof formSchema>, unknown, z.output<typeof formSchema>>({
    resolver: zodResolver(requireBirthDate ? selfSignupSchema : formSchema),
    defaultValues: student
      ? {
          name: student.name,
          phone: maskPhone(student.phone),
          cpf: maskCpf(student.cpf),
          email: student.email ?? "",
          birthDate: isoToBrDate(student.birthDate),
          heightCm: student.heightCm ?? undefined,
          weightKg: student.weightKg ? Number(student.weightKg) : undefined,
        }
      : undefined,
  });

  // O resolver já entrega convertido: CPF e telefone só com dígitos, data AAAA-MM-DD, números coagidos
  const submit = (values: z.output<typeof formSchema>) =>
    onSubmit({ ...values, email: values.email || undefined });

  const err = "text-sm text-destructive mt-1";
  const hint = "mt-1 text-xs text-[var(--mv-text-soft)]";
  const section = "space-y-4";
  const sectionTitle =
    "mv-mono flex items-center gap-3 text-[10px] uppercase tracking-[0.18em] text-[var(--mv-text-soft)] after:h-px after:flex-1 after:bg-[var(--mv-line)]";

  return (
    <form id={formId} onSubmit={handleSubmit(submit)} className="space-y-7" noValidate>
      <fieldset className={section}>
        <legend className={`${sectionTitle} mb-4 w-full`}>Dados pessoais</legend>
        <div>
          <Label htmlFor="name">Nome completo</Label>
          <Input id="name" placeholder="Ex: João Silva Ribeiro" {...register("name")} />
          {errors.name && <p className={err}>{errors.name.message}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cpf">CPF</Label>
            <Input id="cpf" {...masked("cpf")} {...register("cpf")} />
            {errors.cpf && <p className={err}>{errors.cpf.message}</p>}
          </div>
          <div>
            <Label htmlFor="birthDate">Nascimento</Label>
            <Input id="birthDate" {...masked("date")} {...register("birthDate")} />
            {errors.birthDate && <p className={err}>{errors.birthDate.message}</p>}
          </div>
        </div>
      </fieldset>

      <fieldset className={section}>
        <legend className={`${sectionTitle} mb-4 w-full`}>Contato</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="phone">WhatsApp</Label>
            <Input id="phone" {...masked("phone")} {...register("phone")} />
            {errors.phone ? (
              <p className={err}>{errors.phone.message}</p>
            ) : (
              <p className={hint}>Com DDD</p>
            )}
          </div>
          <div>
            <Label htmlFor="email">E-mail (opcional)</Label>
            <Input id="email" type="email" placeholder="aluno@email.com" {...register("email")} />
            {errors.email && <p className={err}>{errors.email.message}</p>}
          </div>
        </div>
      </fieldset>

      <fieldset className={section}>
        <legend className={`${sectionTitle} mb-4 w-full`}>Medidas</legend>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="heightCm">Altura (cm)</Label>
            <Input id="heightCm" type="number" inputMode="numeric" placeholder="170" onInput={limitNumber(3)} {...register("heightCm")} />
            {errors.heightCm && <p className={err}>{errors.heightCm.message}</p>}
          </div>
          <div>
            <Label htmlFor="weightKg">Peso (kg)</Label>
            <Input id="weightKg" type="number" inputMode="decimal" step="0.1" placeholder="70" onInput={limitNumber(3, 1)} {...register("weightKg")} />
            {errors.weightKg && <p className={err}>{errors.weightKg.message}</p>}
          </div>
          <p className="col-span-2 self-end rounded-xl bg-[var(--mv-brand-50)] px-3.5 py-2.5 text-sm text-[var(--mv-text-soft)] sm:col-span-1">
            Segurança: altura a partir de 140 cm e peso entre {WEIGHT_MIN} e {WEIGHT_MAX} kg.
          </p>
        </div>
      </fieldset>
    </form>
  );
}
