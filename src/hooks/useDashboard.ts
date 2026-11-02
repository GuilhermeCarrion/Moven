"use client";

import type { DashboardData } from "@/components/dashboard/types";
import { apiPrivate } from "@/lib/axios";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

export function useDashboard(month: string) {
  return useQuery({
    queryKey: ["dashboard", month],
    queryFn: async () =>
      (
        await apiPrivate.get<DashboardData>("/dashboard", { params: { month } })
      ).data,
    placeholderData: keepPreviousData, // trocar de mês não pisca a tela
    refetchInterval: 60_000, // a recepção deixa aberta: aulas de hoje e fila andam sozinhas
  });
}
