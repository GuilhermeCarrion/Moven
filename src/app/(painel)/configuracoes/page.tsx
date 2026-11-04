"use client";

import { DashCard } from "@/components/dashboard/DashCard";
import { BrandColorCard } from "@/components/settings/BrandColorCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { RestrictedChip, RestrictedField } from "@/components/schedule/ClassSessionForm";
import { Button } from "@/components/ui/button";
import { useConfirmAction } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useProfessors } from "@/hooks/useProfessors";
import { useSlideIn } from "@/hooks/useSlideIn";
import {
  Settings,
  useCreateSlot,
  useCreateTemplate,
  useDeleteSlot,
  useSettings,
  useUpdateSettings,
  useUpdateSlot,
  useUpdateTemplate,
} from "@/hooks/useSettings";
import { apiError } from "@/lib/apiError";
import { masked } from "@/lib/format";
import { WEEKDAYS } from "@/lib/schedule";
import { ChevronDown, Clock, Pencil, Plus, Power, Users } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";

type Slot = Settings["slots"][number];
type Template = Settings["templates"][number];

const TABS = [
  { value: "grade", label: "Grade de aulas" },
  { value: "academia", label: "Academia" },
] as const;
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // exibe começando pela segunda
const TEMPLATE_NUMBERS = ["durationMin", "minCapacity", "capacity"];
const TIME_PATTERN = "([01]\\d|2[0-3]):[0-5]\\d"; // o mesmo TIME_RE do schema, para o aviso do navegador

const legend =
  "mv-mono mb-3 flex w-full items-center gap-3 text-[10px] uppercase tracking-[0.18em] text-[var(--mv-text-soft)] after:h-px after:flex-1 after:bg-[var(--mv-line)]";
const chip =
  "inline-flex items-center gap-1 rounded-full bg-[var(--mv-surface)] px-2 py-0.5 text-xs font-semibold text-[var(--mv-brand-700)]";

// "08:00" + 50 min = "08:50"
const endTime = (time: string, min: number) => {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + min;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
};

// Lê o formulário como objeto; os campos listados viram número
const read = (e: FormEvent<HTMLFormElement>, numbers: string[] = []) => {
  e.preventDefault();
  const data: Record<string, string | number> = Object.fromEntries(
    new FormData(e.currentTarget) as unknown as Iterable<[string, string]>,
  );
  for (const k of numbers) data[k] = Number(data[k]);
  return data;
};

const feedback = (msg: string, form?: HTMLFormElement) => ({
  onSuccess: () => {
    toast.success(msg);
    form?.reset();
  },
  onError: (e: unknown) => toast.error(apiError(e)),
});

/** Campos do template: os mesmos ao criar e ao editar. */
function TemplateFields({ t, prefix }: { t?: Template; prefix: string }) {
  return (
    <>
      <div>
        <Label htmlFor={`${prefix}-name`}>Nome</Label>
        <Input id={`${prefix}-name`} name="name" placeholder="Ex.: Padrão" defaultValue={t?.name} required />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <Label htmlFor={`${prefix}-duration`}>Duração</Label>
          <Input id={`${prefix}-duration`} name="durationMin" type="number" inputMode="numeric" min={10} defaultValue={t?.durationMin ?? 50} />
        </div>
        <div>
          <Label htmlFor={`${prefix}-min`}>Mínimo</Label>
          <Input id={`${prefix}-min`} name="minCapacity" type="number" inputMode="numeric" min={1} defaultValue={t?.minCapacity ?? 3} />
        </div>
        <div>
          <Label htmlFor={`${prefix}-max`}>Máximo</Label>
          <Input id={`${prefix}-max`} name="capacity" type="number" inputMode="numeric" min={1} defaultValue={t?.capacity ?? 7} />
        </div>
      </div>
      <p className="text-xs text-[var(--mv-text-soft)]">Duração em minutos; mínimo e máximo de alunos.</p>
    </>
  );
}

export default function ConfiguracoesPage() {
  const { data, isLoading, error } = useSettings();
  const { data: professors } = useProfessors();
  const updateSettings = useUpdateSettings();
  const createTemplate = useCreateTemplate();
  const updateTemplate = useUpdateTemplate();
  const createSlot = useCreateSlot();
  const updateSlot = useUpdateSlot();
  const deleteSlot = useDeleteSlot();
  const danger = useConfirmAction();

  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("grade");
  const slide = useSlideIn(TABS.findIndex((t) => t.value === tab));
  // As duas abas ficam montadas (hidden): trocar de aba não perde o que já foi digitado.
  // Sair do hidden reinicia a animação de entrada, sem precisar remontar.
  const panel = (value: typeof tab) =>
    tab === value
      ? `space-y-4 motion-safe:animate-in fade-in-0 duration-300 ease-out sm:space-y-5 ${slide}`
      : "hidden";

  const [showOff, setShowOff] = useState(false);
  const [openDays, setOpenDays] = useState<number[]>([]);
  const [creatingSlot, setCreatingSlot] = useState(false);
  const [editing, setEditing] = useState<Slot | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);

  if (isLoading)
    return <p className="py-8 text-center text-[var(--mv-text-soft)]">Carregando...</p>;
  if (error || !data)
    return <p className="py-8 text-center text-[var(--mv-text-soft)]">{apiError(error)}</p>;

  const activeSlots = data.slots.filter((s) => s.active).length;
  const offSlots = data.slots.length - activeSlots;
  const visible = data.slots.filter((s) => showOff || s.active);
  const templateOf = (s: Slot) => data.templates.find((t) => t.id === s.templateId);

  // Não limpa sozinho: o próximo horário costuma mudar só a hora ou os dias
  const onCreateSlot = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const weekdays = fd.getAll("weekdays").map(Number);
    createSlot.mutate(
      {
        weekdays,
        time: fd.get("time"),
        templateId: fd.get("templateId"),
        professorId: fd.get("professorId"),
        restricted: fd.has("restricted"),
      },
      {
        onSuccess: () =>
          toast.success(
            weekdays.length === 1
              ? "Horário adicionado"
              : `Horário adicionado em ${weekdays.length} dias`,
          ),
        onError: (err) => toast.error(apiError(err)),
      },
    );
  };

  const onSaveSlot = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const s = editing;
    const fd = new FormData(e.currentTarget);
    const next = {
      weekday: Number(fd.get("weekday")),
      time: String(fd.get("time")),
      templateId: String(fd.get("templateId")),
      professorId: String(fd.get("professorId")),
      restricted: fd.has("restricted"),
    };
    // Só o que mudou: cada campo tem um efeito diferente nas aulas futuras
    const patch = Object.fromEntries(
      Object.entries(next).filter(([k, v]) => v !== s[k as keyof typeof next]),
    );
    if (!Object.keys(patch).length) return setEditing(null);

    const save = () =>
      updateSlot.mutateAsync({ id: s.id, data: patch }).then(() => setEditing(null));

    if ("weekday" in patch || "time" in patch)
      return danger.confirm({
        title: "Mudar dia ou hora?",
        message: `As aulas futuras de ${WEEKDAYS[s.weekday]} às ${s.time} são canceladas, com o crédito devolvido, e quem tem esse horário na agenda fixa fica sem ele. As aulas novas são criadas no horário novo.`,
        confirmLabel: "Mudar horário",
        action: save,
        success: "Horário alterado",
      });

    if (patch.restricted)
      return danger.confirm({
        title: "Tornar este horário restrito?",
        message: `As próximas aulas de ${WEEKDAYS[s.weekday]} às ${s.time} somem do portal e quem tem esse horário na agenda fixa fica sem ele. Quem já tem reserva continua inscrito.`,
        confirmLabel: "Tornar restrito",
        action: save,
        success: "Horário atualizado",
      });

    save().then(
      () => toast.success("Horário atualizado"),
      (err) => toast.error(apiError(err)),
    );
  };

  const askDeactivate = (s: Slot) =>
    danger.confirm({
      title: "Desativar horário?",
      message: `${WEEKDAYS[s.weekday]} às ${s.time}: as aulas futuras deste horário são canceladas e quem tinha reserva recebe o crédito de volta. A agenda fixa dos alunos fica guardada para quando reativar.`,
      confirmLabel: "Desativar",
      action: () =>
        updateSlot
          .mutateAsync({ id: s.id, data: { active: false } })
          .then(() => setEditing(null)),
      success: "Horário desativado",
    });

  const reactivate = (s: Slot) =>
    updateSlot
      .mutateAsync({ id: s.id, data: { active: true } })
      .then(() => setEditing(null))
      .then(
        () => toast.success("Horário reativado"),
        (err) => toast.error(apiError(err)),
      );

  const askDelete = (s: Slot) =>
    danger.confirm({
      title: "Excluir horário?",
      message: `${WEEKDAYS[s.weekday]} às ${s.time} será apagado de vez. Só dá pra excluir um horário que nunca gerou aula.`,
      confirmLabel: "Excluir",
      action: () => deleteSlot.mutateAsync(s.id).then(() => setEditing(null)),
      success: "Horário excluído",
    });

  // Selects de template e professor: os mesmos ao criar e ao editar
  const refSelects = (prefix: string, slot?: Slot) => (
    <>
      <div>
        <Label htmlFor={`${prefix}-template`}>Template</Label>
        <Select
          id={`${prefix}-template`}
          name="templateId"
          required
          defaultValue={slot?.templateId}
          options={data.templates.map((t) => ({ value: t.id, label: t.name }))}
        />
      </div>
      <div>
        <Label htmlFor={`${prefix}-professor`}>Professor</Label>
        <Select
          id={`${prefix}-professor`}
          name="professorId"
          required
          defaultValue={slot?.professorId}
          options={[
            // professor inativo não está na lista: sem isto o select trocaria por outro sem avisar
            ...(slot && !professors?.some((p) => p.id === slot.professorId)
              ? [{ value: slot.professorId, label: `${slot.professor.name} (inativo)` }]
              : []),
            ...(professors ?? []).map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
      </div>
    </>
  );

  const slotForm = (prefix: string) => (
    <form onSubmit={onCreateSlot} className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-[var(--mv-text)]">Dias da semana</legend>
        <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap">
          {WEEK_ORDER.map((wd) => (
            <label
              key={wd}
              className="flex h-11 cursor-pointer select-none items-center justify-center rounded-xl border border-[var(--mv-line)] text-sm font-semibold text-[var(--mv-text-soft)] transition-colors hover:bg-[var(--mv-brand-50)] has-[:checked]:border-transparent has-[:checked]:bg-[var(--mv-brand)] has-[:checked]:text-white has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[var(--mv-brand)]/20 sm:w-16"
            >
              <input type="checkbox" name="weekdays" value={wd} className="sr-only" />
              {WEEKDAYS[wd].slice(0, 3)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid items-end gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <Label htmlFor={`${prefix}-time`}>Horário</Label>
          <Input id={`${prefix}-time`} name="time" {...masked("time")} pattern={TIME_PATTERN} title="Hora como 08:00" required />
        </div>
        {refSelects(prefix)}
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <RestrictedField name="restricted" />
        <div className="flex flex-shrink-0 gap-2 sm:justify-end">
          <Button type="reset" variant="secondary">
            Limpar
          </Button>
          <Button type="submit" disabled={createSlot.isPending} className="flex-1 sm:flex-none">
            <Plus className="h-[18px] w-[18px]" /> Adicionar
          </Button>
        </div>
      </div>
      {!data.templates.length && (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          Crie um template mais abaixo antes de adicionar horários.
        </p>
      )}
    </form>
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow={`Configurações · ${activeSlots} ${activeSlots === 1 ? "horário fixo" : "horários fixos"}`}
        title="Configurações"
        description="A grade fixa de aulas, os modelos de turma, o prazo de cancelamento e a cor da academia."
      />

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--mv-line)] bg-[var(--mv-surface)] p-1 sm:max-w-sm">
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
          </button>
        ))}
      </div>

      <div className={panel("grade")}>
        {/* Novo horário: no topo, para não precisar rolar a grade; no celular abre numa janela */}
        <Button onClick={() => setCreatingSlot(true)} className="w-full sm:hidden">
          <Plus className="h-[18px] w-[18px]" /> Novo horário
        </Button>
        <DashCard
          className="hidden sm:block"
          title="Novo horário"
          subtitle="Marque um ou mais dias: o mesmo horário é criado em todos eles."
        >
          {slotForm("slot")}
        </DashCard>

        {/* Grade: uma coluna por dia, cada uma com a linha do tempo das aulas */}
        <DashCard
          title="Grade semanal"
          subtitle="Horários fixos que viram aulas toda semana. Clique em um horário para alterar."
          action={
            <button
              type="button"
              onClick={() => setShowOff((v) => !v)}
              aria-pressed={showOff}
              className={`flex h-10 flex-shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                showOff
                  ? "border-transparent bg-[var(--mv-brand-100)] text-[var(--mv-brand-700)]"
                  : "border-[var(--mv-line)] text-[var(--mv-text-soft)] hover:bg-[var(--mv-brand-50)]"
              }`}
            >
              <Power className="h-4 w-4" />
              <span className="hidden sm:inline">Mostrar desativados</span>
              <span className="sm:hidden">Desativados</span> ({offSlots})
            </button>
          }
        >
          {!visible.length ? (
            <p className="rounded-2xl border border-dashed border-[var(--mv-line)] py-8 text-center text-sm text-[var(--mv-text-soft)]">
              {data.slots.length
                ? "Todos os horários estão desativados."
                : "Nenhum horário na grade ainda."}
            </p>
          ) : (
            // Semana lado a lado só em tela larga (xl). Abaixo disso, cada dia abre e fecha como o card da agenda
            <div className="grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 xl:gap-x-3 xl:gap-y-5">
              {WEEK_ORDER.map((wd) => {
                const slots = visible.filter((s) => s.weekday === wd);
                const open = openDays.includes(wd);
                return (
                  // dia vazio só ocupa lugar quando dá para ver a semana inteira lado a lado
                  <section
                    key={wd}
                    className={`min-w-0 overflow-hidden rounded-2xl bg-[var(--mv-brand-50)] xl:overflow-visible xl:rounded-none xl:bg-transparent ${slots.length ? "" : "hidden xl:block"}`}
                  >
                    <h3>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDays((d) => (open ? d.filter((x) => x !== wd) : [...d, wd]))
                        }
                        aria-expanded={open}
                        className="flex w-full items-center gap-2 p-3.5 text-left xl:pointer-events-none xl:border-b xl:border-[var(--mv-line)] xl:p-0 xl:pb-2"
                      >
                        <span className="flex-shrink-0 font-bold text-[var(--mv-text)]">{WEEKDAYS[wd]}</span>
                        {/* fechado: os horários já ficam à vista */}
                        <span
                          className={`min-w-0 flex-1 truncate text-sm tabular-nums text-[var(--mv-text-soft)] xl:hidden ${open ? "invisible" : ""}`}
                        >
                          {slots.map((s) => s.time).join(" · ")}
                        </span>
                        <span className="mv-mono ml-auto hidden text-[11px] tabular-nums text-[var(--mv-text-soft)] xl:inline">{slots.length}</span>
                        <ChevronDown
                          className={`h-[18px] w-[18px] flex-shrink-0 text-[var(--mv-text-soft)] transition-transform xl:hidden ${open ? "rotate-180" : ""}`}
                        />
                      </button>
                    </h3>
                    {slots.length ? (
                      <div
                        className={`border-t border-[var(--mv-line)] bg-[color-mix(in_srgb,var(--mv-text)_5%,var(--mv-surface))] p-3 xl:block xl:border-0 xl:bg-transparent xl:p-0 xl:pt-3 ${open ? "" : "hidden"}`}
                      >
                      <ol className="relative space-y-2 before:absolute before:bottom-6 before:left-[5px] before:top-6 before:w-px before:bg-[var(--mv-line)]">
                        {slots.map((s) => {
                          const t = templateOf(s);
                          return (
                            <li key={s.id} className="relative pl-5">
                              <span
                                aria-hidden
                                className={`absolute left-0 top-[18px] h-[11px] w-[11px] rounded-full ${
                                  s.active
                                    ? "bg-[var(--mv-brand)] ring-4 ring-[var(--mv-brand)]/15"
                                    : "border-2 border-[var(--mv-text-soft)]/50 bg-[var(--mv-surface)]"
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setEditing(s)}
                                aria-label={`Alterar ${WEEKDAYS[wd]} às ${s.time}`}
                                className={`w-full rounded-2xl p-3 text-left transition-colors ${
                                  s.active
                                    ? "bg-[var(--mv-brand-50)] hover:bg-[var(--mv-brand-100)]"
                                    : "border border-dashed border-[var(--mv-line)] opacity-60 hover:opacity-100"
                                }`}
                              >
                                <span className="block text-lg font-bold leading-none tabular-nums text-[var(--mv-text)]">
                                  {s.time}
                                </span>
                                {t && (
                                  <span className="mt-1 block text-xs tabular-nums text-[var(--mv-text-soft)]">
                                    até {endTime(s.time, t.durationMin)}
                                  </span>
                                )}
                                <span className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-[var(--mv-text)]">
                                  {s.template.name}
                                </span>
                                <span className="block truncate text-xs text-[var(--mv-text-soft)]">
                                  {s.professor.name}
                                </span>
                                {s.restricted && (
                                  <span className="mt-2 mr-1 inline-block">
                                    <RestrictedChip />
                                  </span>
                                )}
                                {!s.active && (
                                  <span className="mt-2 inline-block rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Desativado
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-[var(--mv-text-soft)]">Sem aulas</p>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </DashCard>

        {/* Templates */}
        <DashCard
          title="Templates de aula"
          subtitle="Modelos de turma usados na grade. Alterar um template vale para as próximas aulas dele."
        >
          <div className="grid gap-5 md:grid-cols-2">
            <ul className="space-y-2">
              {data.templates.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center gap-2 rounded-2xl bg-[var(--mv-brand-50)] py-2.5 pl-3.5 pr-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[var(--mv-text)]">{t.name}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <span className={chip}>
                        <Clock className="h-3.5 w-3.5" /> {t.durationMin} min
                      </span>
                      <span className={chip}>
                        <Users className="h-3.5 w-3.5" /> {t.minCapacity}–{t.capacity}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingTemplate(t)}
                    title="Editar"
                    aria-label={`Editar ${t.name}`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--mv-text-soft)] transition-colors hover:bg-[var(--mv-brand-100)] hover:text-[var(--mv-text)]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </li>
              ))}
              {!data.templates.length && (
                <li className="rounded-2xl border border-dashed border-[var(--mv-line)] py-5 text-center text-sm text-[var(--mv-text-soft)]">
                  Nenhum template ainda.
                </li>
              )}
            </ul>

            <form
              onSubmit={(e) =>
                createTemplate.mutate(
                  read(e, TEMPLATE_NUMBERS),
                  feedback("Template criado", e.currentTarget),
                )
              }
            >
              <fieldset className="space-y-3">
                <legend className={legend}>Novo template</legend>
                <TemplateFields prefix="tpl" />
                <Button type="submit" variant="secondary" disabled={createTemplate.isPending} className="w-full">
                  <Plus className="h-[18px] w-[18px]" /> Criar template
                </Button>
              </fieldset>
            </form>
          </div>
        </DashCard>
      </div>

      {/* Celular: prazo, disparos e cor, nessa ordem. Desktop: disparos ocupa a coluna da direita */}
      <div className={panel("academia")}>
        <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
          {/* Prazo de cancelamento */}
          <DashCard
            title="Prazo de cancelamento"
            subtitle="Até esse prazo o aluno cancela sem custo. Depois dele, o crédito da aula é debitado."
          >
            <form
              key={data.cancelWindowHours}
              onSubmit={(e) =>
                updateSettings.mutate(read(e, ["cancelWindowHours"]), feedback("Prazo salvo"))
              }
              className="flex items-end gap-2"
            >
              <div className="flex-1">
                <Label htmlFor="cw-hours">Horas antes da aula</Label>
                <Input
                  id="cw-hours"
                  name="cancelWindowHours"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={48}
                  defaultValue={data.cancelWindowHours}
                />
              </div>
              <Button type="submit" disabled={updateSettings.isPending}>
                Salvar
              </Button>
            </form>
          </DashCard>

          {/* Disparos automáticos */}
          <DashCard
            className="lg:col-start-2 lg:row-span-2 lg:row-start-1"
            title="Disparos automáticos"
            subtitle="Quando saem o lembrete de aula e o aviso de vencimento do plano. As boas-vindas saem logo depois do cadastro."
          >
            <form
              key={`${data.reminderHours}-${data.planExpiryDays}-${data.quietStart}-${data.quietEnd}`}
              onSubmit={(e) =>
                updateSettings.mutate(
                  read(e, ["reminderHours", "planExpiryDays"]),
                  feedback("Disparos salvos"),
                )
              }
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
                    defaultValue={data.reminderHours}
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
                    defaultValue={data.planExpiryDays}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="quiet-start">Sem disparos das</Label>
                  <Input id="quiet-start" name="quietStart" {...masked("time")} pattern={TIME_PATTERN} title="Hora como 22:00" defaultValue={data.quietStart} required />
                </div>
                <div>
                  <Label htmlFor="quiet-end">Até as</Label>
                  <Input id="quiet-end" name="quietEnd" {...masked("time")} pattern={TIME_PATTERN} title="Hora como 07:00" defaultValue={data.quietEnd} required />
                </div>
              </div>
              <p className="text-xs text-[var(--mv-text-soft)]">
                O que cairia nesse período sai 1 hora antes de ele começar. Para não bloquear nada, use o mesmo horário nos dois campos.
              </p>
              <div className="flex justify-end">
                <Button type="submit" disabled={updateSettings.isPending}>
                  Salvar
                </Button>
              </div>
            </form>
          </DashCard>

          <BrandColorCard saved={data.brandColor} />
        </div>
      </div>

      {/* Celular: continua aberta depois de adicionar, para criar outro mudando só a hora ou os dias */}
      <Modal
        open={creatingSlot}
        onClose={() => setCreatingSlot(false)}
        title="Novo horário"
        description="Marque um ou mais dias: o mesmo horário é criado em todos eles."
      >
        {slotForm("new-slot")}
      </Modal>

      {/* Alterar um horário da grade */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `${WEEKDAYS[editing.weekday]} às ${editing.time}` : ""}
        description="Vale para as próximas aulas deste horário. Aula alterada só naquela data continua como está."
        footer={
          editing && (
            <>
              {editing.active ? (
                <Button variant="destructive" onClick={() => askDeactivate(editing)} className="mr-auto">
                  Desativar
                </Button>
              ) : (
                <div className="mr-auto flex gap-2">
                  <Button variant="secondary" onClick={() => reactivate(editing)}>
                    Reativar
                  </Button>
                  <Button variant="destructive" onClick={() => askDelete(editing)}>
                    Excluir
                  </Button>
                </div>
              )}
              <Button type="submit" form="slot-form" disabled={updateSlot.isPending} className="sm:min-w-36">
                {updateSlot.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </>
          )
        }
      >
        {editing && (
          <form id="slot-form" key={editing.id} onSubmit={onSaveSlot} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="edit-weekday">Dia</Label>
                <Select
                  id="edit-weekday"
                  name="weekday"
                  defaultValue={String(editing.weekday)}
                  options={WEEK_ORDER.map((wd) => ({ value: String(wd), label: WEEKDAYS[wd] }))}
                />
              </div>
              <div>
                <Label htmlFor="edit-time">Horário</Label>
                <Input id="edit-time" name="time" {...masked("time")} pattern={TIME_PATTERN} title="Hora como 08:00" defaultValue={editing.time} required />
              </div>
              {refSelects("edit", editing)}
            </div>
            <RestrictedField name="restricted" defaultChecked={editing.restricted} />
            <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
              Mudar o dia ou a hora cancela as aulas futuras deste horário, com o crédito devolvido, e
              ele sai da agenda fixa dos alunos.
            </p>
          </form>
        )}
      </Modal>

      {/* Editar um template */}
      <Modal
        open={!!editingTemplate}
        onClose={() => setEditingTemplate(null)}
        title={editingTemplate ? `Editar ${editingTemplate.name}` : ""}
        description="Vale para as próximas aulas deste template. As que já aconteceram não mudam."
        footer={
          <Button type="submit" form="template-form" disabled={updateTemplate.isPending} className="w-full sm:w-auto sm:min-w-36">
            {updateTemplate.isPending ? "Salvando..." : "Salvar"}
          </Button>
        }
      >
        {editingTemplate && (
          <form
            id="template-form"
            key={editingTemplate.id}
            className="space-y-3"
            onSubmit={(e) =>
              updateTemplate.mutate(
                { id: editingTemplate.id, data: read(e, TEMPLATE_NUMBERS) },
                {
                  onSuccess: () => {
                    toast.success("Template atualizado");
                    setEditingTemplate(null);
                  },
                  onError: (err) => toast.error(apiError(err)),
                },
              )
            }
          >
            <TemplateFields t={editingTemplate} prefix="edit-tpl" />
          </form>
        )}
      </Modal>

      {danger.dialog}
    </div>
  );
}
