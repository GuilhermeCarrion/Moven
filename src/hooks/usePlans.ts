"use client";

import { apiPrivate } from "@/lib/axios";
import { Plan } from "@/types/models";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const KEY = ["plans"];

export function usePlans(onlyActive = false, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...KEY, { onlyActive }],
    queryFn: async () =>
      (
        await apiPrivate.get<Plan[]>(
          `/plans${onlyActive ? "?active=true" : ""}`,
        )
      ).data,
  });
}

export function useCreatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => apiPrivate.post("/plans", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdatePlan(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => apiPrivate.patch(`/plans/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeactivatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPrivate.delete(`/plans/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useReactivatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPrivate.patch(`/plans/${id}`, { active: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

// Exclusão definitiva: a API só aceita inativo e sem histórico (senão devolve o motivo)
export function useDeletePlanPermanently() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiPrivate.delete(`/plans/${id}`, { params: { permanent: 1 } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
