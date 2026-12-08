"use client";

import { DashCard } from "@/components/dashboard/DashCard";
import { usePackageHistory } from "@/hooks/useStudentPackages";
import { isoToBrDate } from "@/lib/format";
import type { PackageOrigin, PackageSnapshot, StudentPackage } from "@/types/models";

const originLabel: Record<PackageOrigin, string> = {
  IMPORT: "Importação",
  SALE: "Venda",
  RENEWAL: "Renovação",
  ADJUST: "Ajuste",
  CANCEL: "Cancelamento",
};

const money = (v: string) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

// Campos que aparecem no "antes → depois" do ajuste
const fields: [keyof PackageSnapshot, string, (v: string) => string][] = [
  ["plan", "Plano", (v) => v],
  ["creditsRemaining", "Créditos", (v) => v],
  ["expiresAt", "Validade", isoToBrDate],
  ["startedAt", "Compra", isoToBrDate],
  ["price", "Valor", money],
];

const summary = (s: PackageSnapshot) =>
  `${s.creditsRemaining} de ${s.creditsTotal} créditos · vale até ${isoToBrDate(s.expiresAt)} · compra ${isoToBrDate(s.startedAt)} · ${money(s.price)}`;

export function PackageHistory({
  studentId,
  packages,
}: {
  studentId: string;
  packages: StudentPackage[];
}) {
  const { data: events, isLoading } = usePackageHistory(studentId);
  // Pacotes de antes do histórico existir
  const logged = new Set(events?.map((e) => e.packageId));
  const unlogged = packages.filter((p) => !logged.has(p.id));

  return (
    <DashCard title="Histórico de pacotes" subtitle="Quem lançou, ajustou ou cancelou cada pacote.">
      {isLoading ? (
        <p className="text-sm text-[var(--mv-text-soft)]">Carregando...</p>
      ) : !events?.length && !unlogged.length ? (
        <p className="text-sm text-[var(--mv-text-soft)]">Nenhum pacote ainda.</p>
      ) : (
        <ul className="divide-y divide-[var(--mv-line)]">
          {events?.map((e) => {
            const plan = (e.after ?? e.before)?.plan ?? "Plano";
            const changes =
              e.origin === "ADJUST" && e.before && e.after
                ? fields.filter(([k]) => e.before![k] !== e.after![k])
                : [];
            return (
              <li key={e.id} className="py-2.5 first:pt-0 last:pb-0">
                <p className="text-sm text-[var(--mv-text)]">
                  <span className="font-semibold">{originLabel[e.origin]}</span> · {plan}
                </p>
                <p className="text-xs text-[var(--mv-text-soft)]">
                  {e.actorName ?? "Sistema"} · {when(e.createdAt)}
                </p>
                {e.origin === "CANCEL" ? null : changes.length ? (
                  <ul className="mt-1 text-xs tabular-nums text-[var(--mv-text-soft)]">
                    {changes.map(([k, label, fmt]) => (
                      <li key={k}>
                        {label}: {fmt(String(e.before![k]))} → {fmt(String(e.after![k]))}
                      </li>
                    ))}
                  </ul>
                ) : (
                  e.after && <p className="mt-1 text-xs tabular-nums text-[var(--mv-text-soft)]">{summary(e.after)}</p>
                )}
              </li>
            );
          })}
          {unlogged.map((p) => (
            <li key={p.id} className="py-2.5 first:pt-0 last:pb-0">
              <p className="text-sm text-[var(--mv-text)]">
                <span className="font-semibold">Sem registro</span> · {p.plan?.name ?? "Plano"}
              </p>
              <p className="text-xs text-[var(--mv-text-soft)]">
                Lançado antes do histórico existir · comprado em {new Date(p.startedAt).toLocaleDateString("pt-BR")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </DashCard>
  );
}
