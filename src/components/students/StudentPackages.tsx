"use client";

import { DashCard } from "@/components/dashboard/DashCard";
import { usePlans } from "@/hooks/usePlans";
import {
  useAdjustPackage,
  useAssignPackage,
  useCancelPackage,
  useStudentPackages,
} from "@/hooks/useStudentPackages";
import { apiError } from "@/lib/apiError";
import { StudentPackage, StudentPackageStatus } from "@/types/models";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Select } from "../ui/select";
import { useConfirmAction } from "@/components/ui/confirm-dialog";
import { PackageDraft, PackageForm, draftFromPackage, draftFromPlan, readDraft } from "./PackageForm";
import { PackageHistory } from "./PackageHistory";

const statusLabel: Record<StudentPackageStatus, string> = {
  ACTIVE: "Ativo",
  EXPIRED: "Vencido",
  DEPLETED: "Esgotado",
  CANCELLED: "Cancelado",
};

const statusColor: Record<StudentPackageStatus, string> = {
  ACTIVE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  EXPIRED: "bg-red-500/10 text-red-700 dark:text-red-300",
  DEPLETED: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  CANCELLED: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
};

const chip = "flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold";
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
const money = (v: string) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function StudentPackages({
  studentId,
  studentActive,
  readOnly = false,
}: {
  studentId: string;
  studentActive: boolean;
  readOnly?: boolean; // professor só consulta
}) {
  const { data: packages, isLoading } = useStudentPackages(studentId);
  const { data: plans } = usePlans(true, !readOnly); // Só planos ativos
  const assign = useAssignPackage();
  const adjust = useAdjustPackage(studentId);
  const cancel = useCancelPackage(studentId);
  const danger = useConfirmAction();
  const [draft, setDraft] = useState<PackageDraft | null>(null); // atribuir
  const [editing, setEditing] = useState<{ pkg: StudentPackage; draft: PackageDraft } | null>(null);

  const plan = plans?.find((p) => p.id === draft?.planId);
  const active = packages?.filter((p) => p.status === "ACTIVE") ?? [];
  const past = packages?.filter((p) => p.status !== "ACTIVE") ?? [];

  const choosePlan = (planId: string) => {
    const p = plans?.find((x) => x.id === planId);
    setDraft(p ? draftFromPlan(p) : null);
  };

  const handleAssign = () => {
    const { values } = readDraft(draft!);
    if (!values) return;
    assign.mutate(
      { studentId, ...values },
      {
        onSuccess: () => {
          toast.success("Pacote atribuído");
          setDraft(null);
        },
        onError: (e) => toast.error(apiError(e)),
      },
    );
  };

  const handleAdjust = () => {
    const { values } = readDraft(editing!.draft);
    if (!values) return;
    adjust.mutate(
      { id: editing!.pkg.id, updatedAt: editing!.pkg.updatedAt, ...values },
      {
        onSuccess: () => {
          toast.success("Pacote ajustado");
          setEditing(null);
        },
        onError: (e) => {
          toast.error(apiError(e));
          setEditing(null); // a lista recarrega com os números atuais para conferir
        },
      },
    );
  };

  // O plano atual pode ter sido desativado: continua na lista para não sumir do ajuste
  const planOptions = (pkg: StudentPackage) => {
    const options = (plans ?? []).map((p) => ({ value: p.id, label: p.name }));
    if (!options.some((o) => o.value === pkg.planId))
      options.unshift({ value: pkg.planId, label: `${pkg.plan?.name ?? "Plano"} (inativo)` });
    return options;
  };

  const editForm = (pkg: StudentPackage) => (
    <div className="space-y-3">
      <PackageForm
        idPrefix={`adjust-${pkg.id}`}
        draft={editing!.draft}
        onChange={(d) => setEditing({ pkg, draft: d })}
        planOptions={planOptions(pkg)}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => setEditing(null)}>
          Voltar
        </Button>
        <Button size="sm" onClick={handleAdjust} disabled={adjust.isPending || !!readDraft(editing!.draft).error}>
          {adjust.isPending ? "Salvando..." : "Salvar ajuste"}
        </Button>
      </div>
    </div>
  );

  const startEdit = (pkg: StudentPackage) => setEditing({ pkg, draft: draftFromPackage(pkg) });

  // Valor e data da compra: só quem gerencia recebe o valor
  const purchase = (pkg: StudentPackage) =>
    pkg.price !== undefined ? ` · comprado em ${day(pkg.startedAt)} · ${money(pkg.price)}` : "";

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        {!readOnly && studentActive && (
          <DashCard title="Atribuir pacote">
            <label htmlFor="assign-plan" className="sr-only">
              Plano
            </label>
            <Select
              id="assign-plan"
              placeholder="Selecione um plano..."
              value={draft?.planId ?? ""}
              onValueChange={choosePlan}
              options={(plans ?? []).map((p) => ({ value: p.id, label: p.name }))}
            />
            {draft && plan && (
              <div className="mt-3 space-y-3">
                {active.length > 0 && (
                  <p role="status" className="rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-200">
                    Este aluno já tem {active.length === 1 ? "um pacote ativo" : `${active.length} pacotes ativos`} (
                    {active.map((p) => `${p.plan?.name ?? "Plano"}, ${p.creditsRemaining} créditos`).join("; ")}).
                    Confira para não lançar em duplicidade.
                  </p>
                )}
                {/* key: trocar de plano recomeça os campos e a validade volta a seguir a compra */}
                <PackageForm
                  key={draft.planId}
                  idPrefix="assign"
                  draft={draft}
                  onChange={setDraft}
                  validityDays={Number(plan.validityDays)}
                />
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setDraft(null)}>
                    Limpar
                  </Button>
                  <Button onClick={handleAssign} disabled={assign.isPending || !!readDraft(draft).error}>
                    {assign.isPending ? "Atribuindo..." : "Atribuir"}
                  </Button>
                </div>
              </div>
            )}
          </DashCard>
        )}

        <DashCard title="Pacotes ativos">
          {isLoading ? (
            <p className="text-sm text-[var(--mv-text-soft)]">Carregando...</p>
          ) : active.length ? (
            <ul className="space-y-2">
              {active.map((pkg) => (
                <li key={pkg.id} className="rounded-2xl bg-[var(--mv-brand-50)] p-3.5">
                  {editing?.pkg.id === pkg.id ? (
                    editForm(pkg)
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[var(--mv-text)]">
                            {pkg.plan?.name ?? "Plano"}
                          </p>
                          <p className="text-sm text-[var(--mv-text-soft)]">
                            {pkg.creditsRemaining} de {pkg.creditsTotal} créditos · vence {day(pkg.expiresAt)}
                            {purchase(pkg)}
                          </p>
                        </div>
                        <span className={`${chip} ${statusColor[pkg.status]}`}>{statusLabel[pkg.status]}</span>
                      </div>

                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="mr-1 h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--mv-brand-100)]">
                          <div
                            className="h-full rounded-full bg-[var(--mv-brand)]"
                            style={{ width: `${(pkg.creditsRemaining / pkg.creditsTotal) * 100}%` }}
                          />
                        </div>
                        {!readOnly && (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => startEdit(pkg)}>
                              Ajustar
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() =>
                                danger.confirm({
                                  title: "Cancelar pacote?",
                                  message: "Os créditos que sobraram deixam de valer, e as reservas que dependiam deles serão canceladas por falta de crédito.",
                                  confirmLabel: "Cancelar pacote",
                                  action: () => cancel.mutateAsync(pkg.id),
                                  success: "Pacote cancelado",
                                })
                              }
                            >
                              Cancelar
                            </Button>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--mv-text-soft)]">Nenhum pacote ativo.</p>
          )}
        </DashCard>
      </div>

      <div className="space-y-4">
        <DashCard title="Pacotes anteriores">
          {past.length ? (
            <ul className="divide-y divide-[var(--mv-line)]">
              {past.map((pkg) =>
                editing?.pkg.id === pkg.id ? (
                  <li key={pkg.id} className="py-2.5 first:pt-0 last:pb-0">
                    {editForm(pkg)}
                  </li>
                ) : (
                  <li key={pkg.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--mv-text)]">
                        {pkg.plan?.name ?? "Plano"}
                      </p>
                      <p className="text-xs tabular-nums text-[var(--mv-text-soft)]">
                        {pkg.creditsRemaining} de {pkg.creditsTotal} créditos · até {day(pkg.expiresAt)}
                        {purchase(pkg)}
                      </p>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-2">
                      {/* Vencido ou esgotado ainda pode ser corrigido; cancelado não volta */}
                      {!readOnly && pkg.status !== "CANCELLED" && (
                        <Button variant="secondary" size="sm" onClick={() => startEdit(pkg)}>
                          Ajustar
                        </Button>
                      )}
                      <span className={`${chip} ${statusColor[pkg.status]}`}>{statusLabel[pkg.status]}</span>
                    </div>
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p className="text-sm text-[var(--mv-text-soft)]">Nenhum pacote anterior.</p>
          )}
        </DashCard>

        {!readOnly && <PackageHistory studentId={studentId} packages={packages ?? []} />}
      </div>
      {danger.dialog}
    </div>
  );
}
