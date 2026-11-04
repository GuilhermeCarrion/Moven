"use client";

import { useState } from "react";
import { MonthCalendar } from "@/components/schedule/MonthCalendar";
import { ClassHistory, useStudentHistory } from "@/hooks/useStudentHistory";
import { useStudentRecurrence } from "@/hooks/useStudentRecurrence";
import { calDot, CALENDAR_LEGEND, HOLLOW, scheduleGaps } from "@/lib/myClasses";
import { upcomingOccurrences } from "@/lib/schedule";

/** Aulas do próprio aluno: status de cada uma e o calendário do mês (Minhas aulas e Aulas). */

// mesmo formato de chave do MonthCalendar
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export const sameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b);
const byDate = (a: ClassHistory, b: ClassHistory) =>
  +new Date(a.startAt) - +new Date(b.startAt);

/** Histórico do aluno separado em próximas/anteriores + as falhas da agenda fixa e os pontinhos do mês. */
export function useMyClasses() {
  const { data, isLoading } = useStudentHistory();
  const { data: rec } = useStudentRecurrence();
  const now = Date.now();

  const groups = [...(data ?? [])].sort(byDate);
  const isUpcoming = (g: ClassHistory) =>
    !!g.activeAppointment && new Date(g.startAt).getTime() >= now;
  const upcoming = groups.filter(isUpcoming);
  const history = groups.filter((g) => !isUpcoming(g)).reverse();

  // Agenda fixa: datas dos próximos 30 dias (mesma conta da recorrência) sem nenhum registro
  const gaps = rec
    ? scheduleGaps(
        upcomingOccurrences(rec.slots.filter((s) => rec.mine.includes(s.id))),
        groups,
      )
    : [];

  const sessionsByDay = new Map<
    string,
    { id: string; name: string; dot?: string }[]
  >();
  const put = (d: Date, item: { id: string; name: string; dot: string }) =>
    sessionsByDay.set(dayKey(d), [...(sessionsByDay.get(dayKey(d)) ?? []), item]);
  for (const g of groups)
    put(new Date(g.startAt), {
      id: g.classSessionId,
      name: g.className,
      dot: calDot(g, isUpcoming(g)),
    });
  for (const o of gaps)
    put(o.startAt, { id: `${o.slot.id}-${+o.startAt}`, name: o.slot.name, dot: HOLLOW });

  return {
    isLoading,
    groups,
    upcoming,
    history,
    isUpcoming,
    gaps,
    sessionsByDay,
    hasFixed: !!rec?.mine.length,
  };
}

/** Calendário do mês com as aulas do aluno (cor por status) e a legenda. */
export function MyCalendar({
  selected,
  onSelect,
}: {
  selected: Date;
  onSelect: (d: Date) => void;
}) {
  const { sessionsByDay, hasFixed } = useMyClasses();
  const [cursor, setCursor] = useState(selected);
  const legend = [
    ...CALENDAR_LEGEND,
    ...(hasFixed ? [[HOLLOW, "Agenda fixa sem reserva"]] : []),
  ];

  return (
    <div className="space-y-3">
      <MonthCalendar
        cursor={cursor}
        selected={selected}
        sessionsByDay={sessionsByDay}
        onSelect={onSelect}
        onPrev={() =>
          setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))
        }
        onNext={() =>
          setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))
        }
        onToday={() => {
          setCursor(new Date());
          onSelect(new Date());
        }}
      />
      <p className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs font-medium text-[var(--mv-text-soft)]">
        {legend.map(([dot, label]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${dot}`} /> {label}
          </span>
        ))}
      </p>
    </div>
  );
}
