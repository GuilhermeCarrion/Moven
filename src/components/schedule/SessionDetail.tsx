import {
  useAppointmentAction,
  useAppointmentsBySession,
  useBookAppointment,
  useSetAttendance,
} from "@/hooks/useAppointments";
import { useCancelClassSession, useUpdateClassSession } from "@/hooks/useClassSessions";
import { useStudents } from "@/hooks/useStudents";
import { apiError } from "@/lib/apiError";
import { ATTENDANCE_WINDOW_MIN, formatClassTime } from "@/lib/schedule";
import {
  AppointmentStatus,
  ClassSession,
  AttendanceStatus,
} from "@/types/models";
import { Check, CheckCheck, Pencil, Plus, TriangleAlert, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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

// Aula encerrada: o que importa é o resultado da presença
const attendanceResult = (a: AttendanceStatus) =>
  a === "PRESENT"
    ? { label: "Presente", cls: apptStatus.CONFIRMED.cls }
    : a === "ABSENT" || a === "NO_SHOW"
      ? { label: "Faltou", cls: apptStatus.CANCELLED.cls }
      : { label: "Sem registro", cls: apptStatus.RESCHEDULED.cls };

const textBtn =
  "flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold transition-colors";
const dangerBtn = `${textBtn} text-red-600 hover:bg-red-500/10 dark:text-red-300`;

export function SessionDetail({ session }: { session: ClassSession }) {
  const { data: appts, isLoading } = useAppointmentsBySession(session.id);
  const { data: students } = useStudents();
  const book = useBookAppointment();
  const action = useAppointmentAction();
  const danger = useConfirmAction();
  const setAtt = useSetAttendance();
  const update = useUpdateClassSession();
  const cancelClass = useCancelClassSession();
  const [editing, setEditing] = useState(false);
  const [studentId, setStudentId] = useState("");

  // Cada momento mostra só o que dá para fazer: antes confirma e cancela,
  // perto da aula marca presença (mesma janela da API), depois fica só o resultado
  const start = new Date(session.startAt).getTime();
  const now = Date.now();
  const margin = ATTENDANCE_WINDOW_MIN * 60_000;
  const started = start < now;
  const presenceOpen =
    now >= start - margin &&
    now <= start + session.durationMin * 60_000 + margin;
  const closed = started && !presenceOpen;

  const activeAppts = appts?.filter(
    (a) => a.status !== "CANCELLED" && a.status !== "RESCHEDULED",
  );
  const booked = activeAppts?.length ?? 0;
  const confirmedCount =
    activeAppts?.filter((a) => a.status === "CONFIRMED").length ?? 0;
  const presentCount =
    activeAppts?.filter((a) => a.attendance === "PRESENT").length ?? 0;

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
    <div className="space-y-3">
      {/* Lista de alunos: a ocupação já está no card, aqui só o que falta saber */}
      {isLoading ? (
        <p className="text-sm text-[var(--mv-text-soft)]">Carregando...</p>
      ) : booked === 0 ? (
        <p className="text-sm text-[var(--mv-text-soft)]">Nenhum aluno agendado.</p>
      ) : (
        <div>
          <p className="mv-mono flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.16em] text-[var(--mv-text-soft)]">
            <span>Alunos</span>
            <span className="tabular-nums">
              {closed
                ? `${presentCount} de ${booked} ${booked === 1 ? "presente" : "presentes"}`
                : `${confirmedCount} de ${booked} ${booked === 1 ? "confirmado" : "confirmados"}`}
            </span>
          </p>
          <ul className="mt-1 divide-y divide-[var(--mv-line)]">
            {activeAppts?.map((a) => {
              const name = a.student?.name ?? "Aluno";
              const chip = closed ? attendanceResult(a.attendance) : apptStatus[a.status];
              return (
                <li key={a.id} className="py-2.5 last:pb-0">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-semibold text-[var(--mv-text)]">{name}</span>
                    <span className={`flex-shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${chip.cls}`}>
                      {chip.label}
                    </span>
                  </div>

                  {!closed && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {presenceOpen ? (
                        <>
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
                        </>
                      ) : (
                        a.status === "BOOKED" && (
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
                        )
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
                          className={`ml-auto ${dangerBtn}`}
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Agendar aluno: some com a aula lotada ou já começada */}
      {!started && booked < session.capacity && (
        <div className="space-y-2">
        {session.cancelClosed && (
          <p className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
            O prazo de cancelamento já passou: quem for agendado agora não consegue cancelar.
          </p>
        )}
        <div className="flex gap-2">
          <select
            aria-label="Agendar aluno"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className={`${selectCls} flex-1`}
          >
            <option value="">Agendar aluno...</option>
            {students
              ?.filter((s) => s.active && !activeAppts?.some((a) => a.studentId === s.id))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
          <Button
            onClick={handleBook}
            disabled={book.isPending}
            title="Agendar"
            aria-label="Agendar aluno selecionado"
            className="size-11 px-0"
          >
            <Plus className="h-[18px] w-[18px]" />
          </Button>
        </div>
        </div>
      )}

      {/* A aula inteira, só esta data: discreto, longe dos alunos */}
      {!started && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--mv-line)] pt-2">
          <button
            onClick={() => setEditing(true)}
            className={`${textBtn} text-[var(--mv-text-soft)] hover:bg-[var(--mv-brand-50)] hover:text-[var(--mv-text)]`}
          >
            <Pencil className="h-4 w-4" /> Editar<span className="hidden sm:inline">aula</span>
          </button>
          <button onClick={askCancelClass} className={dangerBtn}>
            Cancelar aula
          </button>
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
