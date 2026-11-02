"use client";

import { DashboardOverview } from "@/components/dashboard/DashboardOverview";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboard } from "@/hooks/useDashboard";
import { apiError } from "@/lib/apiError";
import { currentMonth, monthLongLabel, shiftMonth } from "@/lib/schedule";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

const navBtn =
  "flex h-9 w-9 items-center justify-center rounded-lg text-[var(--mv-text-soft)] transition-colors hover:bg-[var(--mv-brand-50)] hover:text-[var(--mv-text)] disabled:pointer-events-none disabled:opacity-30";

export default function DashboardPage() {
  const { user } = useAuth();
  const [month, setMonth] = useState(() => currentMonth());
  const { data, isLoading, error, dataUpdatedAt } = useDashboard(month);

  if (isLoading)
    return <p className="py-8 text-center text-[var(--mv-text-soft)]">Carregando...</p>;
  if (error || !data)
    return <p className="py-8 text-center text-[var(--mv-text-soft)]">{apiError(error)}</p>;

  // anda junto com os dados, que recarregam a cada minuto
  const now = new Date(dataUpdatedAt);
  const hour = now.getHours();
  const label = monthLongLabel(month);

  return (
    <DashboardOverview
      data={data}
      financial={user?.role !== "PROFESSOR"}
      monthName={label.split(" ")[0]}
      showQueue={month === currentMonth(now)}
      nowMin={hour * 60 + now.getMinutes()}
      greeting={hour < 12 ? "Bom dia," : hour < 18 ? "Boa tarde," : "Boa noite,"}
      name={user?.name?.split(" ")[0] ?? ""}
      dateLabel={new Intl.DateTimeFormat("pt-BR", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(now)}
      actions={
        <div className="flex items-center gap-1 rounded-xl border border-[var(--mv-line)] bg-[var(--mv-surface)] p-1">
          <button
            onClick={() => setMonth(shiftMonth(month, -1))}
            aria-label="Mês anterior"
            className={navBtn}
          >
            <ChevronLeft className="h-[18px] w-[18px]" />
          </button>
          <span
            aria-live="polite"
            className="min-w-36 text-center text-sm font-semibold text-[var(--mv-text)] first-letter:uppercase"
          >
            {label}
          </span>
          <button
            onClick={() => setMonth(shiftMonth(month, 1))}
            disabled={month >= currentMonth(now)}
            aria-label="Próximo mês"
            className={navBtn}
          >
            <ChevronRight className="h-[18px] w-[18px]" />
          </button>
        </div>
      }
    />
  );
}
