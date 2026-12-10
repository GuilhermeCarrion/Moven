"use client";

import { DashCard } from "@/components/dashboard/DashCard";
import { ClassBlocks, ClassRow, part, time } from "@/components/student/ClassRow";
import { Button } from "@/components/ui/button";
import { useSlideIn } from "@/hooks/useSlideIn";
import { ClassHistory } from "@/hooks/useStudentHistory";
import { useStudentPackages } from "@/hooks/useStudentPackages";
import { useStudentRecord } from "@/hooks/useStudents";
import { apiError } from "@/lib/apiError";
import { formatCpf, formatPhone, isoToBrDate } from "@/lib/format";
import {
  attendanceOf,
  futureHeadline,
  historyHeadline,
  isUpcomingClass,
} from "@/lib/myClasses";
import { WEEKDAYS } from "@/lib/schedule";
import { Student } from "@/types/models";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { StudentPackages } from "./StudentPackages";

const DAY = 86_400_000;
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // agenda fixa começando pela segunda
const TABS = [
  { value: "pacotes", label: "Pacotes" },
  { value: "aulas", label: "Aulas" },
  { value: "agenda", label: "Agenda", more: " fixa" }, // "fixa" não cabe nas 4 abas do celular
  { value: "cadastro", label: "Cadastro" },
] as const;
const dateBR = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Tile({
  label,
  value,
  hint,
  warn = false,
}: {
  label: string;
  value: string;
  hint: string;
  warn?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-[22px] border border-[var(--mv-line)] bg-[var(--mv-surface)] p-3.5 sm:p-4">
      <p className="text-xs font-medium text-[var(--mv-text-soft)]">{label}</p>
      <p
        className={`mt-1 truncate text-xl font-bold tracking-tight sm:text-2xl ${warn ? "text-amber-700 dark:text-amber-300" : "text-[var(--mv-text)]"}`}
      >
        {value}
      </p>
      <p className="mt-0.5 line-clamp-2 text-xs text-[var(--mv-text-soft)]">{hint}</p>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--mv-text-soft)]">{label}</dt>
      <dd className="truncate font-medium tabular-nums text-[var(--mv-text)]" title={value}>
        {value}
      </dd>
    </div>
  );
}

/**
 * Ficha do aluno: resumo sempre à vista e uma aba por assunto (pacotes, aulas, agenda fixa, cadastro).
 * No lg só o conteúdo da aba rola (a janela é `wide`); no celular tudo rola junto e as abas grudam no topo.
 */
export function StudentRecord({
  student,
  readOnly,
  onEdit,
}: {
  student: Student;
  readOnly: boolean; // professor só consulta
  onEdit: () => void;
}) {
  const { data, isLoading, error } = useStudentRecord(student.id);
  const { data: packages } = useStudentPackages(student.id);
  // Abre em Pacotes: é para isso que a lista e a dashboard trazem até aqui
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("pacotes");
  const slide = useSlideIn(TABS.findIndex((t) => t.value === tab));
  // Abas montadas (hidden): trocar de aba não perde o plano escolhido nem as aulas abertas
  const panel = (value: typeof tab) =>
    tab === value
      ? `motion-safe:animate-in fade-in-0 duration-300 ease-out lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1 ${slide}`
      : "hidden";

  const now = Date.now();
  const byDate = (a: ClassHistory, b: ClassHistory) => +new Date(a.startAt) - +new Date(b.startAt);
  const groups = [...(data?.history ?? [])].sort(byDate);
  const upcoming = groups.filter((g) => isUpcomingClass(g, now));
  const history = groups.filter((g) => !isUpcomingClass(g, now)).reverse();

  const marks = groups.map((g) => attendanceOf(g.events)?.type).filter(Boolean);
  const present = marks.filter((t) => t === "PRESENT").length;
  const next = upcoming[0];

  // Vence primeiro o pacote que acaba antes: é ele que importa para a recepção
  const expiring = (packages ?? [])
    .filter((p) => p.status === "ACTIVE")
    .sort((a, b) => +new Date(a.expiresAt) - +new Date(b.expiresAt))[0];
  const daysLeft = expiring && Math.ceil((+new Date(expiring.expiresAt) - now) / DAY);

  const row = (g: ClassHistory) =>
    isUpcomingClass(g, now) ? (
      <ClassRow
        key={g.classSessionId}
        g={g}
        headline={futureHeadline(g.activeAppointment!)}
        upcoming
        selfLabel="pelo aluno"
      />
    ) : (
      <ClassRow
        key={g.classSessionId}
        g={g}
        headline={historyHeadline(g.events)}
        selfLabel="pelo aluno"
      />
    );

  if (error) return <p className="py-8 text-center text-[var(--mv-text-soft)]">{apiError(error)}</p>;
  if (isLoading || !data)
    return <p className="py-8 text-center text-[var(--mv-text-soft)]">Carregando...</p>;

  const { credits, fixed } = data;

  return (
    <div className="space-y-4 lg:flex lg:h-full lg:flex-col lg:space-y-0 lg:gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Créditos livres"
          value={String(credits.free)}
          hint={`${credits.balance} no saldo · ${plural(credits.reserved, "reservada", "reservadas")}`}
          warn={credits.free === 0}
        />
        <Tile
          label="Validade"
          value={
            !expiring
              ? "Sem pacote"
              : daysLeft! <= 0
                ? "Vence hoje"
                : plural(daysLeft!, "dia", "dias")
          }
          hint={expiring ? `${expiring.plan?.name ?? "Plano"} · até ${dateBR(expiring.expiresAt)}` : "Nenhum pacote ativo"}
          warn={!expiring || daysLeft! <= 7}
        />
        <Tile
          label="Presença"
          value={marks.length ? `${Math.round((present / marks.length) * 100)}%` : "—"}
          hint={marks.length ? `${present} de ${plural(marks.length, "aula", "aulas")}` : "Sem presença registrada"}
        />
        <Tile
          label="Próxima aula"
          value={next ? `${part(next.startAt, { weekday: "short" })} ${part(next.startAt, { day: "2-digit", month: "2-digit" })}` : "—"}
          hint={next ? `${time(next.startAt)} · ${next.className}` : "Nenhuma reservada"}
        />
      </div>

      <div className="sticky -top-5 z-10 grid grid-cols-4 gap-1 rounded-xl border border-[var(--mv-line)] bg-[var(--mv-surface)] p-1 sm:-top-6 lg:static lg:max-w-xl">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            aria-pressed={tab === t.value}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
              tab === t.value
                ? "bg-[var(--mv-brand-100)] text-[var(--mv-brand-700)]"
                : "text-[var(--mv-text-soft)] hover:bg-[var(--mv-brand-50)]"
            }`}
          >
            {t.label}
            {"more" in t && <span className="hidden sm:inline">{t.more}</span>}
          </button>
        ))}
      </div>

      <div className={panel("pacotes")}>
        <StudentPackages studentId={student.id} studentActive={student.active} readOnly={readOnly} />
      </div>

      {/* No lg, próximas e histórico lado a lado, cada um com a própria rolagem */}
      <div className={panel("aulas")}>
        <div className="grid grid-cols-1 items-start gap-4 lg:h-full lg:grid-cols-2">
          {[
            { title: "Próximas", list: upcoming, none: "Nenhuma aula reservada." },
            { title: "Histórico", list: history, none: "Nenhuma aula anterior." },
          ].map((c) => (
            <DashCard
              key={c.title}
              title={`${c.title} · ${c.list.length}`}
              className="lg:max-h-full lg:overflow-y-auto"
            >
              {c.list.length ? (
                <ClassBlocks list={c.list} row={row} />
              ) : (
                <p className="rounded-2xl border border-dashed border-[var(--mv-line)] py-10 text-center text-sm text-[var(--mv-text-soft)]">
                  {c.none}
                </p>
              )}
            </DashCard>
          ))}
        </div>
      </div>

      <div className={panel("agenda")}>
        <DashCard title="Agenda fixa" subtitle="Reservada automaticamente toda semana, enquanto houver crédito.">
          {fixed.length ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {[...fixed]
                .sort(
                  (a, b) =>
                    WEEK_ORDER.indexOf(a.weekday) - WEEK_ORDER.indexOf(b.weekday) ||
                    a.time.localeCompare(b.time),
                )
                .map((s) => (
                  <li key={s.id} className="min-w-0 rounded-2xl bg-[var(--mv-brand-50)] p-3 text-sm">
                    <p className="font-bold tabular-nums text-[var(--mv-text)]">
                      {WEEKDAYS[s.weekday].slice(0, 3)} {s.time}
                    </p>
                    <p className="mt-1 truncate font-medium text-[var(--mv-text)]">{s.name}</p>
                    <p className="truncate text-xs text-[var(--mv-text-soft)]">{s.professor}</p>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--mv-text-soft)]">O aluno não tem horários fixos.</p>
          )}
        </DashCard>
      </div>

      <div className={panel("cadastro")}>
        <DashCard
          title="Dados cadastrais"
          action={
            !readOnly && (
              <Button variant="secondary" size="sm" onClick={onEdit}>
                <Pencil className="h-4 w-4" /> Editar
              </Button>
            )
          }
        >
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-4">
            <Field label="Telefone" value={formatPhone(student.phone)} />
            <Field label="CPF" value={formatCpf(student.cpf)} />
            <Field label="Nascimento" value={student.birthDate ? isoToBrDate(student.birthDate) : "—"} />
            <Field label={student.importedAt ? "Importado" : "Cadastro"} value={dateBR(student.registredAt)} />
            <Field label="Altura" value={student.heightCm ? `${student.heightCm} cm` : "—"} />
            <Field label="Peso" value={Number(student.weightKg) ? `${Number(student.weightKg)} kg` : "—"} />
            <div className="col-span-2">
              <Field label="E-mail" value={student.email || "—"} />
            </div>
          </dl>
        </DashCard>
      </div>
    </div>
  );
}
