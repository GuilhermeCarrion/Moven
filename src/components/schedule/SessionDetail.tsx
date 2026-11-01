import {
  useAppointmentAction,
  useAppointmentsBySession,
  useBookAppointment,
  useSetAttendance,
} from "@/hooks/useAppointments";
import { useCancelClassSession, useUpdateClassSession } from "@/hooks/useClassSessions";
import { useStudents } from "@/hooks/useStudents";
import { apiError } from "@/lib/apiError";
import { formatClassTime } from "@/lib/schedule";
import {
  AppointmentStatus,
  ClassSession,
  AttendanceStatus,
} from "@/types/models";
import { Check, CheckCheck, Pencil, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { initials } from "../layout/Sidebar";
import { Button } from "../ui/button";
import { Modal } from "../ui/modal";
import { useConfirmAction } from "@/components/ui/confirm-dialog";
import { ClassSessionForm, selectCls } from "./ClassSessionForm";

// exportados para a réplica da landing (Recursos › Presença)
export const apptStatus: Record<AppointmentStatus, { label: string; cls: string }> = {
  BOOKED: { label: "Agendado", cls: "bg-[var(--mv-brand-100)] text-[var(--mv-brand-700)]" },
  CONFIRMED: { label: "Confirmado", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  CANCELLED: { label: "Cancelado", cls: "bg-red-500/10 text-red-600 dark:text-red-300" },
  RESCHEDULED: { label: "Remarcado", cls: "bg-slate-500/10 text-slate-600 dark:text-slate-300" },
};

export const pill =
  "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition-colors";
export const pillOff =
  "border-[var(--mv-line)] text-[var(--mv-text-soft)] hover:bg-[var(--mv-brand-50)] hover:text-[var(--mv-text)]";

export function SessionDetail({ session }: { session: ClassSession }) {
  const { data: appts, isLoading } = useAppointmentsBySession(session.id);
  const { data: students } = useStudents();
  const book = useBookAppointment();
  const action = useAppointmentAction();
  const danger = useConfirmAction();
  // depois que a aula começa só sobra marcar presença
  const started = new Date(session.startAt).getTime() < Date.now();
  const setAtt = useSetAttendance();
  const update = useUpdateClassSession();
  const cancelClass = useCancelClassSession();
  const [editing, setEditing] = useState(false);
  const [studentId, setStudentId] = useState("");

  const activeAppts = appts?.filter(
    (a) => a.status !== "CANCELLED" && a.status !== "RESCHEDULED",
  );
  const booked = activeAppts?.length ?? 0;
  const confirmedCount =
    activeAppts?.filter((a) => a.status === "CONFIRMED").length ?? 0;

  const handleBook = () => {
    if (!studentId) return toast.error("Selecione um aluno");
    book.mutate(
      { studentId, classSessionId: session.id },
      {
        onSuccess: () => {
          toast.success("Aluno agendado");
          setStudentId("");
        },
        onError: (e) => toast.error(apiError(e)),
      },
    );
  };

  const mark = (id: string, attendance: AttendanceStatus) =>
    setAtt.mutate(
      { id, attendance },
      { onError: (e) => toast.error(apiError(e)) },
    );

  const askCancelClass = () =>
    danger.confirm({
      title: "Cancelar esta aula?",
      message: booked
        ? `Só esta data: as outras aulas não mudam. ${booked === 1 ? "A reserva é cancelada" : `As ${booked} reservas são canceladas`} e ninguém perde crédito. Os alunos veem em Minhas Aulas, mas não recebem aviso no WhatsApp. Não dá para desfazer.`
        : "Só esta data: as outras aulas não mudam. A aula sai da agenda dos alunos. Não dá para desfazer.",
      confirmLabel: "Cancelar aula",
      action: () => cancelClass.mutateAsync(session.id),
      success: "Aula cancelada",
    });

  if (session.status === "CANCELLED") {
    const affected = appts?.filter((a) => a.cancelReason === "CLASS_CANCELLED") ?? [];
    return (
      <p className="text-sm text-[var(--mv-text-soft)]">
        {isLoading
          ? "Carregando..."
          : affected.length
            ? `Aula cancelada, ninguém perdeu crédito. Reservas canceladas: ${affected.map((a) => a.student?.name ?? "Aluno").join(", ")}.`
            : "Aula cancelada. Não havia reservas."}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* Totalizador */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-[var(--mv-brand-100)] px-3 py-1 font-semibold tabular-nums text-[var(--mv-brand-700)]">
          {booked}/{session.capacity} agendados
        </span>
        <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
          <CheckCheck className="h-3.5 w-3.5" aria-hidden /> {confirmedCount} confirmados
        </span>
      </div>

      {/* Agendar aluno */}
      {!started && (
        <div>
          <label htmlFor={`book-${session.id}`} className="text-sm font-medium text-[var(--mv-text)]">
            Agendar aluno
          </label>
          <div className="mt-1.5 flex gap-2">
            <select
              id={`book-${session.id}`}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className={`${selectCls} flex-1`}
            >
              <option value="">Selecione...</option>
              {students
                ?.filter((s) => s.active)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
            <Button onClick={handleBook} disabled={book.isPending}>
              Agendar
            </Button>
          </div>
        </div>
      )}

      {/* Lista de alunos */}
      {isLoading ? (
        <p className="text-sm text-[var(--mv-text-soft)]">Carregando...</p>
      ) : booked === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--mv-line)] py-5 text-center text-sm text-[var(--mv-text-soft)]">
          Nenhum aluno agendado ainda.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--mv-line)]">
          {activeAppts?.map((a) => {
            const name = a.student?.name ?? "Aluno";
            const st = apptStatus[a.status];
            return (
              <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--mv-brand-100)] text-[11px] font-bold text-[var(--mv-brand-700)]">
                    {initials(name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-[var(--mv-text)]">{name}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[42px]">
                  <button
                    aria-pressed={a.attendance === "PRESENT"}
                    onClick={() => mark(a.id, "PRESENT")}
                    className={`${pill} ${
                      a.attendance === "PRESENT"
                        ? "border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : pillOff
                    }`}
                  >
                    <Check className="h-4 w-4" /> Presente
                  </button>
                  <button
                    aria-pressed={a.attendance === "ABSENT"}
                    onClick={() => mark(a.id, "ABSENT")}
                    className={`${pill} ${
                      a.attendance === "ABSENT"
                        ? "border-transparent bg-red-500/10 text-red-600 dark:text-red-300"
                        : pillOff
                    }`}
                  >
                    <X className="h-4 w-4" /> Faltou
                  </button>
                  {!started && a.status === "BOOKED" && (
                    <button
                      onClick={() =>
                        action.mutate(
                          { id: a.id, action: "confirm" },
                          { onError: (e) => toast.error(apiError(e)) },
                        )
                      }
                      className={`${pill} ${pillOff}`}
                    >
                      <CheckCheck className="h-4 w-4" /> Confirmar
                    </button>
                  )}
                  {!started && (
                    <button
                      title="Cancelar agendamento"
                      aria-label={`Cancelar agendamento de ${name}`}
                      onClick={() =>
                        danger.confirm({
                          title: "Cancelar agendamento?",
                          message: `${name} sai desta aula e a vaga é liberada. Se o prazo de cancelamento já passou, o crédito não volta.`,
                          confirmLabel: "Cancelar agendamento",
                          action: () => action.mutateAsync({ id: a.id, action: "cancel" }),
                          success: "Agendamento cancelado",
                        })
                      }
                      className="ml-auto flex h-9 items-center rounded-lg px-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-300"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* A aula inteira, só esta data */}
      {!started && (
        <div className="flex flex-wrap gap-2 border-t border-[var(--mv-line)] pt-3">
          <Button variant="secondary" onClick={() => setEditing(true)} className="flex-1">
            <Pencil className="h-4 w-4" /> Editar aula
          </Button>
          <Button variant="destructive" onClick={askCancelClass} className="flex-1">
            Cancelar aula
          </Button>
        </div>
      )}

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Editar aula"
        description={`Vale só para ${formatClassTime(new Date(session.startAt))}. Para mudar o horário, cancele e crie outra aula.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)} className="hidden sm:inline-flex">
              Voltar
            </Button>
            <Button
              type="submit"
              form={`edit-${session.id}`}
              disabled={update.isPending}
              className="w-full sm:w-auto sm:min-w-44"
            >
              {update.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </>
        }
      >
        <ClassSessionForm
          session={session}
          formId={`edit-${session.id}`}
          onSubmit={(data) =>
            update.mutate(
              { id: session.id, data },
              {
                onSuccess: () => {
                  toast.success("Aula atualizada");
                  setEditing(false);
                },
                onError: (e) => toast.error(apiError(e)),
              },
            )
          }
        />
      </Modal>
      {danger.dialog}
    </div>
  );
}
