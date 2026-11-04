"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarDays, CheckCheck, Clock } from "lucide-react";
import Link from "next/link";
import {
  MyCalendar,
  sameDay,
  useMyClasses,
} from "@/components/student/MyCalendar";
import {
  ClassBlocks,
  ClassRow as Row,
  dateTime,
  listCls,
  part,
  time,
} from "@/components/student/ClassRow";
import { AMBER, futureHeadline, historyHeadline, HOLLOW } from "@/lib/myClasses";
import { ClassHistory } from "@/hooks/useStudentHistory";
import { useAppointmentAction } from "@/hooks/useStudentClasses";
import { useConfirmAction } from "@/components/ui/confirm-dialog";
import { apiError } from "@/lib/apiError";
import { cancelDeadline } from "@/lib/cancelWindow";
import { useStudentCredits } from "@/hooks/useStudentCredits";
import { useSlideIn } from "@/hooks/useSlideIn";

const TABS = ["proximas", "historico", "calendario"] as const;
// entrada de conteúdo trocado (aba, dia do calendário): remonta pela key e aparece suave
const enter = "motion-safe:animate-in fade-in-0 duration-300 ease-out";

export default function MinhasAulasPage() {
  const { isLoading, groups, upcoming, history, isUpcoming, gaps } =
    useMyClasses();
  const action = useAppointmentAction();
  const danger = useConfirmAction();
  const { data: credits } = useStudentCredits();
  const windowH = credits?.cancelWindowHours ?? 4;
  const [tab, setTab] = useState<(typeof TABS)[number]>("proximas");
  const [day, setDay] = useState(() => new Date());
  const slide = useSlideIn(TABS.indexOf(tab));

  const actingId = action.isPending
    ? (action.variables as { id: string }).id
    : null;
  const onAction = (id: string, act: "confirm" | "cancel") =>
    action.mutate(
      { id, action: act },
      {
        onSuccess: () =>
          toast.success(
            act === "confirm" ? "Presença confirmada" : "Agendamento cancelado",
          ),
        onError: (e) => toast.error(apiError(e)),
      },
    );

  const dayGroups = groups.filter((g) => sameDay(new Date(g.startAt), day));
  const dayGaps = gaps.filter((o) => sameDay(o.startAt, day));

  const row = (g: ClassHistory) => {
    if (!isUpcoming(g))
      return (
        <Row
          key={g.classSessionId}
          g={g}
          headline={historyHeadline(g.events)}
        />
      );
    const a = g.activeAppointment!;
    const busy = actingId === a.id;
    const dl = cancelDeadline(g.startAt, windowH);
    return (
      <Row
        key={g.classSessionId}
        g={g}
        headline={futureHeadline(a)}
        upcoming
        // o WhatsApp já perguntou: abre com o botão de confirmar à vista
        defaultOpen={a.status === "BOOKED" && !!a.confirmationSentAt}
      >
        <p
          className={`flex items-center gap-1.5 text-sm ${
            dl.open
              ? "text-[var(--mv-text-soft)]"
              : "text-amber-700 dark:text-amber-300"
          }`}
        >
          <Clock className="h-4 w-4 flex-shrink-0" />
          {dl.open
            ? `Cancele sem custo até ${dl.label}`
            : "Crédito debitado · cancelamento encerrado"}
        </p>
        <div className="flex gap-2 empty:hidden">
          {a.status === "BOOKED" && (
            <button
              disabled={busy}
              onClick={() => onAction(a.id, "confirm")}
              className="flex h-12 flex-[3] items-center justify-center gap-2 rounded-xl bg-[var(--mv-brand)] font-semibold text-white shadow-[0_12px_28px_-14px_var(--mv-brand)] transition-all hover:brightness-110 disabled:opacity-60"
            >
              <CheckCheck className="h-[18px] w-[18px]" /> Confirmar
            </button>
          )}
          {dl.open && (
            <button
              disabled={busy}
              onClick={() =>
                danger.confirm({
                  title: "Cancelar esta aula?",
                  message: `${g.className} · ${dateTime(g.startAt)}. Não tem custo. Se for da sua agenda fixa, essa data não volta a ser reservada.`,
                  confirmLabel: "Cancelar aula",
                  action: () => action.mutateAsync({ id: a.id, action: "cancel" }),
                  success: "Agendamento cancelado",
                })
              }
              className="flex h-12 flex-1 items-center justify-center rounded-xl border border-red-500/30 px-4 font-semibold text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-60 dark:text-red-300"
            >
              Cancelar
            </button>
          )}
        </div>
      </Row>
    );
  };

  const empty = (text: string, cta = false) => (
    <div className="rounded-[22px] border border-dashed border-[var(--mv-line)] bg-[var(--mv-surface)]/60 px-4 py-10 text-center">
      <p className="text-[var(--mv-text-soft)]">{text}</p>
      {cta && (
        <Link
          href="/aluno/aulas"
          className="mt-4 inline-flex h-12 items-center rounded-xl bg-[var(--mv-brand)] px-6 font-semibold text-white shadow-[0_12px_28px_-14px_var(--mv-brand)]"
        >
          Ver aulas para agendar
        </Link>
      )}
    </div>
  );

  const tabCls = (on: boolean) =>
    `flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors ${
      on
        ? "bg-[var(--mv-brand-100)] text-[var(--mv-brand-700)]"
        : "text-[var(--mv-text-soft)] hover:bg-[var(--mv-brand-50)]"
    }`;
  const tabs = [
    { value: "proximas" as const, label: "Próximas", n: upcoming.length },
    { value: "historico" as const, label: "Histórico", n: history.length },
  ];

  const calendar = (
    <div className="space-y-4">
      <MyCalendar selected={day} onSelect={setDay} />

      {/* só esmaece: deslizar aqui somaria com o deslize da aba */}
      <section key={+day} className={enter}>
        <h2 className="mb-2 px-1 font-semibold text-[var(--mv-text)] first-letter:uppercase">
          {day.toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </h2>
        {dayGroups.length + dayGaps.length === 0 ? (
          empty("Nenhuma aula sua neste dia.")
        ) : (
          <ul className={listCls}>
            {dayGroups.map(row)}
            {dayGaps.map((o) => (
              <li key={`${o.slot.id}-${+o.startAt}`} className="flex items-center gap-3 px-3.5 py-3">
                <span className="flex w-10 flex-shrink-0 flex-col items-center leading-none text-amber-700 dark:text-amber-300">
                  <span className="mv-mono text-[10px] uppercase tracking-[0.12em]">
                    {part(o.startAt.toISOString(), { weekday: "short" })}
                  </span>
                  <span className="mt-1 text-xl font-bold tabular-nums">
                    {o.startAt.getDate()}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-[var(--mv-text)]">
                    {o.slot.name}
                  </span>
                  <span className="block text-sm tabular-nums text-[var(--mv-text-soft)]">
                    {time(o.startAt.toISOString())} ·{" "}
                    {/* sem crédito livre a recorrência não reserva; com crédito, dá para agendar à mão */}
                    {credits?.free === 0 ? (
                      "sem crédito livre"
                    ) : (
                      <Link
                        href="/aluno/aulas"
                        className="font-semibold text-[var(--mv-brand-700)] underline-offset-4 hover:underline"
                      >
                        agendar em Aulas
                      </Link>
                    )}
                  </span>
                </span>
                <span
                  className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${AMBER.chip}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${HOLLOW}`} />
                  {credits?.free === 0 ? "Sem crédito" : "Sem reserva"}
                </span>
                <span aria-hidden className="w-5 flex-shrink-0" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* celular: o calendário é só o ícone, para as duas abas caberem com o número */}
      <div className="grid grid-cols-[1fr_1fr_auto] gap-1 rounded-xl border border-[var(--mv-line)] bg-[var(--mv-surface)] p-1 sm:grid-cols-3">
        {tabs.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            aria-pressed={tab === t.value}
            className={tabCls(tab === t.value)}
          >
            {t.label}
            <span className="tabular-nums opacity-70">{t.n}</span>
          </button>
        ))}
        <button
          onClick={() => setTab("calendario")}
          aria-pressed={tab === "calendario"}
          aria-label="Calendário"
          className={`${tabCls(tab === "calendario")} px-3.5`}
        >
          <CalendarDays className="h-[18px] w-[18px]" />
          <span className="hidden sm:inline">Calendário</span>
        </button>
      </div>

      {isLoading ? (
        <p className="py-8 text-center text-[var(--mv-text-soft)]">Carregando...</p>
      ) : (
        <div key={tab} className={`${enter} ${slide}`}>
          {tab === "calendario"
            ? calendar
            : tab === "proximas"
              ? upcoming.length === 0
                ? empty("Nenhuma aula marcada por enquanto.", true)
                : <ClassBlocks list={upcoming} row={row} />
              : history.length === 0
                ? empty("Suas aulas anteriores aparecem aqui.")
                : <ClassBlocks list={history} row={row} />}
        </div>
      )}
      {danger.dialog}
    </div>
  );
}
