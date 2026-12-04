"use client";

import { DashCard } from "@/components/dashboard/DashCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { masked, TIME_HINT, TIME_PATTERN } from "@/lib/format";
import {
  daysUntil,
  dispatchAt,
  formatHour,
  reminderAt,
  reminderCutoffMin,
  type ReminderSettings,
} from "@/lib/schedule";
import { settingsSchema } from "@/schemas/schedule.schema";
import { useState, type FormEvent } from "react";

type Values = ReminderSettings & { planExpiryDays: number };

const readForm = (form: HTMLFormElement) => {
  const d = Object.fromEntries(new FormData(form));
  return {
    ...d,
    reminderHours: Number(d.reminderHours),
    planExpiryDays: Number(d.planExpiryDays),
  } as Values;
};

// Um dia qualquer, com "agora" bem antes: só interessa a distância entre o lembrete e a aula
const LONG_AGO = new Date(0);
const onDay = (time: string) => new Date(`2026-01-15T${time}:00-03:00`);

function reminderText(classTime: string, s: Values) {
  const classAt = onDay(classTime);
  const at = reminderAt(classAt, s, LONG_AGO);
  const days = daysUntil(classAt, at);
  const day =
    days === 0 ? " do mesmo dia" : days === 1 ? " do dia anterior" : `, ${days} dias antes`;
  const moved = classAt.getTime() - at.getTime() > s.reminderHours * 3_600_000;
  return `lembrete às ${formatHour(at)}${day}${moved ? ", adiantado por causa do bloqueio" : ""}.`;
}

function blockText(s: Values) {
  if (s.quietStart === s.quietEnd)
    return "nenhum. Os lembretes e avisos saem a qualquer hora.";
  const early = formatHour(dispatchAt(onDay(s.quietStart), s, LONG_AGO));
  return `das ${s.quietStart} às ${s.quietEnd} os lembretes e avisos não saem. Às ${s.quietEnd} os envios voltam. O que cairia nesse período sai antes, às ${early}.`;
}

/** Disparos automáticos: os exemplos acompanham o que está sendo digitado, com a mesma regra do envio. */
export function DispatchCard({
  saved,
  pending,
  onSave,
  className,
}: {
  saved: Values;
  pending: boolean;
  onSave: (values: Values) => void;
  className?: string;
}) {
  const [preview, setPreview] = useState(saved);
  const [complete, setComplete] = useState(true);

  // Campo pela metade ("2", "22:"): mantém o último exemplo válido, apagado
  const onChange = (e: FormEvent<HTMLFormElement>) => {
    const values = readForm(e.currentTarget);
    const ok = settingsSchema.safeParse(values).success;
    setComplete(ok);
    if (ok) setPreview(values);
  };

  const cutoff = reminderCutoffMin(preview.reminderHours);
  const lines = [
    ["Aula às 08:00:", reminderText("08:00", preview)],
    ["Aula às 19:00:", reminderText("19:00", preview)],
    ["Período bloqueado:", blockText(preview)],
    [
      "Em cima da hora:",
      `faltando menos de ${cutoff === 60 ? "1 hora" : `${cutoff} minutos`} para a aula, o lembrete não é enviado.`,
    ],
  ];

  return (
    <DashCard
      className={className}
      title="Disparos automáticos"
      subtitle="Quando saem o lembrete de aula e o aviso de vencimento do plano. As boas-vindas saem logo depois do cadastro, mesmo no período bloqueado."
    >
      <form
        onChange={onChange}
        onSubmit={(e) => {
          e.preventDefault();
          onSave(readForm(e.currentTarget));
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 items-end gap-3">
          <div>
            <Label htmlFor="reminder-hours">Lembrete (horas antes)</Label>
            <Input
              id="reminder-hours"
              name="reminderHours"
              type="number"
              inputMode="numeric"
              min={1}
              max={72}
              defaultValue={saved.reminderHours}
              required
            />
          </div>
          <div>
            <Label htmlFor="expiry-days">Vencimento (dias antes)</Label>
            <Input
              id="expiry-days"
              name="planExpiryDays"
              type="number"
              inputMode="numeric"
              min={1}
              max={30}
              defaultValue={saved.planExpiryDays}
              required
            />
          </div>
          <div>
            <Label htmlFor="quiet-start">Sem disparos das</Label>
            <Input
              id="quiet-start"
              name="quietStart"
              {...masked("time")}
              pattern={TIME_PATTERN}
              title={TIME_HINT}
              defaultValue={saved.quietStart}
              required
            />
          </div>
          <div>
            <Label htmlFor="quiet-end">Até as</Label>
            <Input
              id="quiet-end"
              name="quietEnd"
              {...masked("time")}
              pattern={TIME_PATTERN}
              title={TIME_HINT}
              defaultValue={saved.quietEnd}
              required
            />
          </div>
        </div>
        <p className="text-xs text-[var(--mv-text-soft)]">
          Para não bloquear nada, use o mesmo horário nos dois campos.
        </p>

        <div className="rounded-2xl bg-[var(--mv-brand-50)] p-4">
          <p className="text-sm font-semibold text-[var(--mv-text)]">Como vai funcionar</p>
          <ul
            aria-live="polite"
            className={`mt-2 space-y-2 text-sm text-[var(--mv-text-soft)] transition-opacity ${complete ? "" : "opacity-50"}`}
          >
            {lines.map(([label, text]) => (
              <li key={label}>
                <span className="font-medium text-[var(--mv-text)]">{label}</span> {text}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            Salvar
          </Button>
        </div>
      </form>
    </DashCard>
  );
}
