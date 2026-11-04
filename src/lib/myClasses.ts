import type { ClassHistory, HistoryEvent } from "@/hooks/useStudentHistory";

// Tons de status (chip + ponto), com variante para o escuro
type Tone = { chip: string; dot: string };
const EMERALD: Tone = {
  chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  dot: "bg-emerald-500",
};
const BRAND: Tone = {
  chip: "bg-[var(--mv-brand-100)] text-[var(--mv-brand-700)]",
  dot: "bg-[var(--mv-brand)]",
};
export const AMBER: Tone = {
  chip: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  dot: "bg-amber-500",
};
const ROSE: Tone = {
  chip: "bg-red-500/10 text-red-600 dark:text-red-300",
  dot: "bg-red-500",
};
const NEUTRAL: Tone = {
  chip: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  dot: "bg-slate-400",
};

// Ponto cheio: o aluno tem ou teve lugar na aula. Vazado: não tem (a forma ajuda quem não distingue a cor)
export const HOLLOW = "border-[1.5px] border-amber-500";
const CANCELLED = "border-[1.5px] border-red-500";

export type Headline = Tone & { label: string };

export function futureHeadline(
  a: NonNullable<ClassHistory["activeAppointment"]>,
): Headline {
  if (a.status === "CONFIRMED") return { label: "Confirmada", ...EMERALD };
  if (a.confirmationSentAt) return { label: "Não respondido", ...AMBER };
  return { label: "Reservada", ...BRAND };
}

// Última marcação de presença da aula, se houver
export const attendanceOf = (events: HistoryEvent[]) =>
  [...events]
    .reverse()
    .find((e) => ["PRESENT", "ABSENT", "NO_SHOW"].includes(e.type));

export const isUpcomingClass = (g: ClassHistory, now = Date.now()) =>
  !!g.activeAppointment && new Date(g.startAt).getTime() >= now;

export function historyHeadline(events: HistoryEvent[]): Headline {
  const att = attendanceOf(events);
  if (att) {
    if (att.type === "PRESENT") return { label: "Compareceu", ...NEUTRAL };
    if (att.type === "ABSENT") return { label: "Faltou (avisou)", ...ROSE };
    return { label: "Não avisado", ...ROSE };
  }
  const last = [...events]
    .reverse()
    .find((e) =>
      ["BOOKED", "CONFIRMED", "CANCELLED", "RESCHEDULED"].includes(e.type),
    );
  if (last?.type === "CANCELLED")
    return { label: "Cancelada", chip: ROSE.chip, dot: CANCELLED };
  if (last?.type === "RESCHEDULED")
    return { label: "Remarcada", chip: NEUTRAL.chip, dot: CANCELLED };
  return { label: "Finalizada", ...NEUTRAL };
}

// Ponto da aula no calendário. "Não respondido" continua reservada: o chip da lista é que avisa
export function calDot(g: ClassHistory, upcoming: boolean) {
  if (!upcoming) return historyHeadline(g.events).dot;
  return g.activeAppointment?.status === "CONFIRMED" ? EMERALD.dot : BRAND.dot;
}

export const CALENDAR_LEGEND = [
  [BRAND.dot, "Reservada"],
  [EMERALD.dot, "Confirmada"],
  [NEUTRAL.dot, "Já foi"],
  [ROSE.dot, "Faltou"],
  [CANCELLED, "Cancelada ou remarcada"],
];

// Datas da agenda fixa sem nenhum registro do aluno: a cancelada já aparece como cancelada
export function scheduleGaps<O extends { startAt: Date }>(
  occurrences: O[],
  groups: Pick<ClassHistory, "startAt">[],
) {
  const known = new Set(groups.map((g) => +new Date(g.startAt)));
  return occurrences.filter((o) => !known.has(+o.startAt));
}
