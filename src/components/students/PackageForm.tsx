"use client";

import type { PackageValues } from "@/hooks/useStudentPackages";
import { brDateToIso, isoToBrDate, masked } from "@/lib/format";
import { addDays, isoDay } from "@/lib/schedule";
import type { Plan, StudentPackage } from "@/types/models";
import { useState } from "react";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select } from "../ui/select";

// Como os campos estão na tela: datas DD/MM/AAAA e números como texto (o usuário pode estar digitando)
export type PackageDraft = {
  planId: string;
  startedAt: string;
  expiresAt: string;
  credits: string;
  price: string;
};

export const draftFromPlan = (plan: Plan): PackageDraft => {
  const today = isoDay();
  return {
    planId: plan.id,
    startedAt: isoToBrDate(today),
    expiresAt: isoToBrDate(addDays(today, Number(plan.validityDays))),
    credits: String(plan.credits),
    price: Number(plan.price).toFixed(2),
  };
};

export const draftFromPackage = (pkg: StudentPackage): PackageDraft => ({
  planId: pkg.planId,
  startedAt: isoToBrDate(isoDay(new Date(pkg.startedAt))),
  expiresAt: isoToBrDate(isoDay(new Date(pkg.expiresAt))),
  credits: String(pkg.creditsRemaining),
  price: Number(pkg.price ?? 0).toFixed(2),
});

// As mesmas regras do servidor, para avisar antes de enviar. O servidor continua decidindo
export function readDraft(d: PackageDraft): { values?: PackageValues; error?: string } {
  const startedAt = brDateToIso(d.startedAt);
  const expiresAt = brDateToIso(d.expiresAt);
  const credits = Number(d.credits);
  const price = Number(d.price.replace(",", "."));
  if (!startedAt) return { error: "Data da compra inválida" };
  if (!expiresAt) return { error: "Validade inválida" };
  if (startedAt > isoDay()) return { error: "A data da compra não pode ser no futuro" };
  if (expiresAt < startedAt) return { error: "A validade não pode ser antes da compra" };
  if (d.credits === "" || !Number.isInteger(credits) || credits < 0)
    return { error: "Créditos devem ser um número inteiro, zero ou mais" };
  if (d.price === "" || Number.isNaN(price) || price < 0) return { error: "Valor inválido" };
  return { values: { planId: d.planId, startedAt, expiresAt, creditsRemaining: credits, price } };
}

export function PackageForm({
  idPrefix,
  draft,
  onChange,
  planOptions,
  validityDays,
}: {
  idPrefix: string;
  draft: PackageDraft;
  onChange: (next: PackageDraft) => void;
  planOptions?: { value: string; label: string }[]; // no ajuste dá para trocar o plano
  validityDays?: number; // ao atribuir: mudar a compra arrasta a validade, até a pessoa mexer nela
}) {
  const [validityTouched, setValidityTouched] = useState(false);
  const set = (field: keyof PackageDraft) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = { ...draft, [field]: e.target.value };
    if (field === "expiresAt") setValidityTouched(true);
    if (field === "startedAt" && validityDays && !validityTouched) {
      const iso = brDateToIso(next.startedAt);
      if (iso) next.expiresAt = isoToBrDate(addDays(iso, validityDays));
    }
    onChange(next);
  };
  const id = (f: string) => `${idPrefix}-${f}`;
  const { error } = readDraft(draft);

  return (
    <div className="space-y-3">
      {planOptions && (
        <div>
          <Label htmlFor={id("plan")}>Plano</Label>
          <Select
            id={id("plan")}
            value={draft.planId}
            onValueChange={(planId) => onChange({ ...draft, planId })}
            options={planOptions}
          />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor={id("started")}>Data da compra</Label>
          <Input id={id("started")} {...masked("date")} value={draft.startedAt} onChange={set("startedAt")} />
        </div>
        <div>
          <Label htmlFor={id("expires")}>Vale até</Label>
          <Input id={id("expires")} {...masked("date")} value={draft.expiresAt} onChange={set("expiresAt")} />
        </div>
        <div>
          <Label htmlFor={id("credits")}>Créditos restantes</Label>
          <Input id={id("credits")} type="number" inputMode="numeric" min={0} value={draft.credits} onChange={set("credits")} />
        </div>
        <div>
          <Label htmlFor={id("price")}>Valor (R$)</Label>
          <Input id={id("price")} type="number" inputMode="decimal" step="0.01" min={0} value={draft.price} onChange={set("price")} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      ) : (
        <p className="text-xs text-[var(--mv-text-soft)]">
          A venda conta no mês da compra. O pacote vale até o fim do dia da validade.
        </p>
      )}
    </div>
  );
}
