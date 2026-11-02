import { apiPrivate } from "@/lib/axios";
import { Professor } from "@/types/models";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const KEY = ["professors"];

// includeInactive: só a tela de Professores; selects de aula/grade listam só ativos
export function useProfessors(includeInactive = false) {
  return useQuery({
    queryKey: [...KEY, includeInactive],
    queryFn: async () =>
      (
        await apiPrivate.get<Professor[]>("/professors", {
          params: includeInactive ? { inactive: 1 } : undefined,
        })
      ).data,
  });
}

export function useReactivateProfessor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiPrivate.patch(`/professors/${id}`, { active: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useCreateProfessor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => apiPrivate.post("/professors", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateProfessor(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => apiPrivate.patch(`/professors/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useCreateProfessorAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; email: string; password: string }) =>
      apiPrivate.post(`/professors/${id}/access`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteProfessor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPrivate.delete(`/professors/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

// Exclusão definitiva: a API só aceita inativo e sem histórico (senão devolve o motivo)
export function useDeleteProfessorPermanently() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiPrivate.delete(`/professors/${id}`, { params: { permanent: 1 } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
