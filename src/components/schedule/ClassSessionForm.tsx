"use client";

import { useProfessors } from "@/hooks/useProfessors";
import { brDateToIso, masked, TIME_RE } from "@/lib/format";
import { ClassSession } from "@/types/models";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import z from "zod";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { AlertTriangle, Lock } from "lucide-react";
import { ComponentProps } from "react";

const formSchema = z
  .object({
    name: z.string().trim().min(3, "Informe o nome da aula"),
    professorId: z.string().uuid("Selecione um professor"),
    date: z.string().refine((v) => !!brDateToIso(v), "Data inválida"),
    time: z.string().regex(TIME_RE, "Hora inválida"),
    durationMin: z.coerce.number().int().positive("Duração inválida"),
    capacity: z.coerce.number().int().positive("Capacidade inválida"),
    minCapacity: z.coerce.number().int().positive("Mínimo inválido"),
    restricted: z.boolean(),
  })
  .refine((d) => d.minCapacity <= d.capacity, {
    message: "O mínimo não pode passar da capacidade",
    path: ["minCapacity"],
  });

interface Props {
  onSubmit: (data: Record<string, unknown>) => void;
  // os botões ficam no rodapé do Modal e enviam este form via atributo `form={formId}`
  formId?: string;
  // editar: já vem preenchido e sem data e hora (o horário não muda)
  session?: ClassSession;
  // nova aula: o dia escolhido no calendário
  day?: Date;
}

const brDate = (d: Date) => d.toLocaleDateString("pt-BR");
const brTime = (d: Date) =>
  d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

// Hoje já vem agora + 5 min. Outro dia fica sem hora, para ninguém salvar um horário que não escolheu
function defaultWhen(day: Date) {
  const soon = new Date(Date.now() + 5 * 60 * 1000);
  return day.toDateString() === new Date().toDateString()
    ? { date: brDate(soon), time: brTime(soon) }
    : { date: brDate(day), time: "" };
}

export const selectCls =
  "h-11 w-full min-w-0 rounded-xl border border-[var(--mv-line)] bg-[var(--mv-field)] px-3 text-base text-[var(--mv-text)] outline-none focus-visible:border-[var(--mv-brand)] focus-visible:ring-4 focus-visible:ring-[var(--mv-brand)]/15";

export const RestrictedChip = () => (
  <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-[var(--mv-brand-100)] px-2 py-0.5 text-[11px] font-semibold text-[var(--mv-brand-700)]">
    <Lock className="h-3 w-3" aria-hidden /> Restrita
  </span>
);

/** O mesmo campo no form da aula e na grade. */
export function RestrictedField(props: ComponentProps<"input">) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--mv-line)] p-3 transition-colors hover:bg-[var(--mv-brand-50)]">
      <input type="checkbox" className="mt-0.5 h-5 w-5 flex-shrink-0 accent-[var(--mv-brand)]" {...props} />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[var(--mv-text)]">Aula restrita</span>
        <span className="mt-0.5 block text-xs text-[var(--mv-text-soft)]">
          Não aparece no portal nem na agenda fixa. Só vê a aula quem a academia inscrever.
        </span>
      </span>
    </label>
  );
}

export function ClassSessionForm({ onSubmit, formId = "class-session-form", session, day = new Date() }: Props) {
  const { data: professors } = useProfessors();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<z.input<typeof formSchema>, unknown, z.output<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: session
      ? {
          name: session.name,
          professorId: session.professorId,
          durationMin: session.durationMin,
          capacity: session.capacity,
          minCapacity: session.minCapacity,
          restricted: session.restricted ?? false,
          date: brDate(new Date(session.startAt)),
          time: brTime(new Date(session.startAt)),
        }
      : {
          durationMin: 60,
          capacity: 12,
          minCapacity: 3,
          restricted: false,
          ...defaultWhen(day),
        },
  });

  const [dateValue, timeValue] = watch(["date", "time"]);
  const iso = brDateToIso(dateValue ?? "");
  const isPast =
    !!iso &&
    new Date(`${iso}T${TIME_RE.test(timeValue ?? "") ? timeValue : "23:59"}:00`).getTime() <
      Date.now() - 60_000;

  // select só acerta o valor inicial se as opções já existirem
  if (session && !professors)
    return <p className="text-sm text-[var(--mv-text-soft)]">Carregando...</p>;

  const err = "text-sm text-destructive mt-1";
  const hint = "mt-1 text-xs text-[var(--mv-text-soft)]";
  const sectionTitle =
    "mv-mono mb-4 flex w-full items-center gap-3 text-[10px] uppercase tracking-[0.18em] text-[var(--mv-text-soft)] after:h-px after:flex-1 after:bg-[var(--mv-line)]";

  return (
    <form
      id={formId}
      onSubmit={handleSubmit(({ date, time, ...data }) =>
        // o navegador sabe o fuso de quem digitou, o servidor(UTC do provedor) não.
        onSubmit(
          session
            ? data
            : { ...data, startAt: new Date(`${brDateToIso(date)}T${time}:00`).toISOString() },
        ),
      )}
      className="space-y-7"
      noValidate
    >
      <fieldset className="space-y-4">
        <legend className={sectionTitle}>Aula</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="name">Nome da aula</Label>
            <Input id="name" placeholder="Ex.: Bungee Iniciante" {...register("name")} />
            {errors.name && <p className={err}>{errors.name.message}</p>}
          </div>
          <div>
            <Label htmlFor="professorId">Professor</Label>
            <select id="professorId" className={selectCls} {...register("professorId")}>
              <option value="">Selecione...</option>
              {professors?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {errors.professorId && <p className={err}>{errors.professorId.message}</p>}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className={sectionTitle}>{session ? "Duração" : "Quando"}</legend>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {!session && (
            <>
              <div>
                <Label htmlFor="date">Data</Label>
                <Input id="date" {...masked("date")} {...register("date")} />
                {errors.date && <p className={err}>{errors.date.message}</p>}
              </div>
              <div>
                <Label htmlFor="time">Hora</Label>
                <Input id="time" {...masked("time")} {...register("time")} />
                {errors.time && <p className={err}>{errors.time.message}</p>}
              </div>
              {isPast && (
                <p className="order-last col-span-2 flex items-center gap-1.5 text-xs text-amber-700 sm:col-span-3 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
                  Essa data já passou — a aula será criada no passado.
                </p>
              )}
            </>
          )}
          <div>
            <Label htmlFor="durationMin">Duração (min)</Label>
            <Input id="durationMin" type="number" inputMode="numeric" {...register("durationMin")} />
            {errors.durationMin && <p className={err}>{errors.durationMin.message}</p>}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className={sectionTitle}>Vagas</legend>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="capacity">Capacidade máx.</Label>
            <Input id="capacity" type="number" inputMode="numeric" {...register("capacity")} />
            {errors.capacity ? <p className={err}>{errors.capacity.message}</p> : <p className={hint}>Alunos por aula</p>}
          </div>
          <div>
            <Label htmlFor="minCapacity">Mínimo</Label>
            <Input id="minCapacity" type="number" inputMode="numeric" {...register("minCapacity")} />
            {errors.minCapacity ? (
              <p className={err}>{errors.minCapacity.message}</p>
            ) : (
              <p className={hint}>Para a aula acontecer</p>
            )}
          </div>
        </div>
        <RestrictedField {...register("restricted")} />
      </fieldset>
    </form>
  );
}
