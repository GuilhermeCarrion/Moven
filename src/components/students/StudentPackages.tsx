"use client";

import { DashCard } from "@/components/dashboard/DashCard";
import { usePlans } from "@/hooks/usePlans";
import {
  useAssignPackage,
  useCancelPackage,
  useStudentPackages,
} from "@/hooks/useStudentPackages";
import { apiError } from "@/lib/apiError";
import { StudentPackageStatus } from "@/types/models";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Select } from "../ui/select";
import { useConfirmAction } from "@/components/ui/confirm-dialog";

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
  const cancel = useCancelPackage(studentId);
  const danger = useConfirmAction();
  const [planId, setPlanId] = useState("");

  const plan = plans?.find((p) => p.id === planId);
  const active = packages?.filter((p) => p.status === "ACTIVE") ?? [];
  const past = packages?.filter((p) => p.status !== "ACTIVE") ?? [];

  const handleAssign = () => {
    assign.mutate(
      { studentId, planId },
      {
        onSuccess: () => {
          toast.success("Pacote atribuído");
          setPlanId("");
        },
        onError: (e) => toast.error(apiError(e)),
      },
    );
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        {!readOnly && studentActive && (
          <DashCard title="Atribuir pacote">
            <label htmlFor="assign-plan" className="sr-only">
              Plano
            </label>
            <div className="flex gap-2">
              <Select
                id="assign-plan"
                placeholder="Selecione um plano..."
                value={planId}
                onValueChange={setPlanId}
                className="flex-1"
                options={(plans ?? []).map((p) => ({ value: p.id, label: p.name }))}
              />
              <Button onClick={handleAssign} disabled={assign.isPending || !planId}>
                {assign.isPending ? "Atribuindo..." : "Atribuir"}
              </Button>
            </div>
            {plan && (
              <p className="mt-2 text-sm text-[var(--mv-text-soft)]">
                {plan.credits} {Number(plan.credits) === 1 ? "aula" : "aulas"} · vence em{" "}
                {new Date(Date.now() + Number(plan.validityDays) * 86_400_000).toLocaleDateString("pt-BR")}
              </p>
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
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--mv-text)]">
                        {pkg.plan?.name ?? "Plano"}
                      </p>
                      <p className="text-sm text-[var(--mv-text-soft)]">
                        {pkg.creditsRemaining} de {pkg.creditsTotal} créditos · vence{" "}
                        {new Date(pkg.expiresAt).toLocaleDateString("pt-BR")}
                      </p>
                    </div>
                    <span className={`${chip} ${statusColor[pkg.status]}`}>{statusLabel[pkg.status]}</span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--mv-brand-100)]">
                      <div
                        className="h-full rounded-full bg-[var(--mv-brand)]"
                        style={{ width: `${(pkg.creditsRemaining / pkg.creditsTotal) * 100}%` }}
                      />
                    </div>
                    {!readOnly && (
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
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--mv-text-soft)]">Nenhum pacote ativo.</p>
          )}
        </DashCard>
      </div>

      <DashCard title="Pacotes anteriores">
        {past.length ? (
          <ul className="divide-y divide-[var(--mv-line)]">
            {past.map((pkg) => (
              <li key={pkg.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--mv-text)]">
                    {pkg.plan?.name ?? "Plano"}
                  </p>
                  <p className="text-xs tabular-nums text-[var(--mv-text-soft)]">
                    {pkg.creditsRemaining} de {pkg.creditsTotal} créditos · até{" "}
                    {new Date(pkg.expiresAt).toLocaleDateString("pt-BR")}
                  </p>
                </div>
                <span className={`${chip} ${statusColor[pkg.status]}`}>{statusLabel[pkg.status]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--mv-text-soft)]">Nenhum pacote anterior.</p>
        )}
      </DashCard>
      {danger.dialog}
    </div>
  );
}
