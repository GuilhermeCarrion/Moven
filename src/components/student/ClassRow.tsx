"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ClassHistory, HistoryEvent } from "@/hooks/useStudentHistory";
import type { Headline } from "@/lib/myClasses";

/** Linha da aula e os blocos por semana: usados em Minhas aulas e na ficha do aluno. */

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
export const part = (iso: string, opt: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleDateString("pt-BR", opt).replace(".", "");
const startOfWeek = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - x.getDay()); // domingo, como em Aulas
  return x;
};

// Grupos da lista: as semanas perto de hoje, depois o mês
function bucket(iso: string, now: Date) {
  const d = new Date(iso);
  const weeks = Math.round(
    (+startOfWeek(d) - +startOfWeek(now)) / (7 * 86_400_000),
  );
  if (weeks === 0) return "Esta semana";
  if (weeks === 1) return "Próxima semana";
  if (weeks === -1) return "Semana passada";
  return d.toLocaleDateString("pt-BR", {
    month: "long",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

function eventLabel(e: HistoryEvent): string {
  switch (e.type) {
    case "BOOKED":
      return "Reservada";
    case "CONFIRMED":
      return "Confirmou presença";
    case "CANCELLED":
      return `Cancelada · ${
        e.creditRefunded === null
          ? "sem custo"
          : e.creditRefunded
            ? "crédito devolvido"
            : "crédito não devolvido"
      }`;
    case "RESCHEDULED":
      return "Remarcou";
    case "PRESENT":
      return "Compareceu";
    case "ABSENT":
      return "Faltou (avisou)";
    case "DEBITED":
      return "Crédito debitado";
    case "NO_SHOW":
      return "Não avisado";
  }
}

function actorLabel(e: HistoryEvent, self: string): string {
  if (e.note) return e.note; // ex.: "via WhatsApp"
  if (e.actorType === "STAFF") return "pela academia";
  if (e.actorType === "SYSTEM") return "automático";
  return self;
}

function eventDot(type: HistoryEvent["type"]): string {
  switch (type) {
    case "CONFIRMED":
    case "PRESENT":
      return "bg-emerald-500";
    case "CANCELLED":
    case "NO_SHOW":
      return "bg-red-500";
    case "RESCHEDULED":
      return "bg-amber-500";
    case "BOOKED":
      return "bg-[var(--mv-brand)]";
    default:
      return "bg-slate-400";
  }
}

export const listCls =
  "divide-y divide-[var(--mv-line)] overflow-hidden rounded-[22px] border border-[var(--mv-line)] bg-[var(--mv-surface)] shadow-[0_1px_2px_rgb(11_21_48/0.04)]";

/** Linha compacta da aula; toca para ver prazo, ações e o que aconteceu (linha do tempo). */
export function ClassRow({
  g,
  headline,
  upcoming = false,
  defaultOpen = false,
  selfLabel = "por você",
  children,
}: {
  g: ClassHistory;
  headline: Headline;
  upcoming?: boolean;
  defaultOpen?: boolean;
  selfLabel?: string; // quem fez a ação quando foi o aluno: muda de quem está lendo
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const chip = (cls: string) => (
    <span
      className={`items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${headline.chip} ${cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${headline.dot}`} />
      {headline.label}
    </span>
  );
  return (
    // @container: em linha estreita (ficha no celular) o status desce para o nome caber
    <li className="@container">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--mv-brand-50)]"
      >
        {/* data: na cor da marca nas próximas, apagada no histórico */}
        <span
          className={`flex w-10 flex-shrink-0 flex-col items-center leading-none ${
            upcoming
              ? "text-[var(--mv-brand-700)]"
              : "text-[var(--mv-text-soft)]"
          }`}
        >
          <span className="mv-mono text-[10px] uppercase tracking-[0.12em]">
            {part(g.startAt, { weekday: "short" })}
          </span>
          <span className="mt-1 text-xl font-bold tabular-nums">
            {new Date(g.startAt).getDate()}
          </span>
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-[var(--mv-text)]">
            {g.className}
          </span>
          <span className="block text-sm tabular-nums text-[var(--mv-text-soft)]">
            {time(g.startAt)}
          </span>
          {chip("mt-1 inline-flex @xs:hidden")}
        </span>

        {chip("hidden flex-shrink-0 @xs:inline-flex")}
        <ChevronDown
          className={`h-5 w-5 flex-shrink-0 text-[var(--mv-text-soft)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* abre e fecha deslizando (linhas da grade de 0fr a 1fr); fechado fica inerte */}
      <div
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        {/* o padding fica no filho: com ele aqui a altura não chegaria a 0 */}
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-4 border-t border-[var(--mv-line)] bg-[color-mix(in_oklch,var(--mv-text)_4%,var(--mv-surface))] px-4 py-4">
            {children}
            <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[4px] before:top-2 before:w-px before:bg-[var(--mv-line)]">
              {g.events.map((e, i) => (
                <li key={i} className="relative flex gap-3">
                  <span
                    className={`relative mt-1.5 h-[9px] w-[9px] flex-shrink-0 rounded-full ring-2 ring-[var(--mv-surface)] ${eventDot(e.type)}`}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-[var(--mv-text)]">
                      {eventLabel(e)}
                    </span>
                    <span className="block text-xs tabular-nums text-[var(--mv-text-soft)]">
                      {actorLabel(e, selfLabel)} · {dateTime(e.createdAt)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </li>
  );
}

/** Lista já ordenada em blocos: "Esta semana", "Próxima semana", "Novembro"... */
export function ClassBlocks({
  list,
  row,
}: {
  list: ClassHistory[];
  row: (g: ClassHistory) => React.ReactNode;
}) {
  const now = new Date();
  const blocks: { label: string; items: ClassHistory[] }[] = [];
  for (const g of list) {
    const label = bucket(g.startAt, now);
    const last = blocks[blocks.length - 1];
    if (last?.label === label) last.items.push(g);
    else blocks.push({ label, items: [g] });
  }
  return (
    <div className="space-y-5">
      {blocks.map((b, i) => (
        <section key={`${b.label}-${i}`}>
          <h2 className="mv-mono mb-2 px-1 text-[11px] uppercase tracking-[0.16em] text-[var(--mv-text-soft)]">
            {b.label} · {b.items.length}
          </h2>
          <ul className={listCls}>{b.items.map(row)}</ul>
        </section>
      ))}
    </div>
  );
}
