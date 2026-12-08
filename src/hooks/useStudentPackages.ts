import { apiPrivate } from "@/lib/axios";
import { PackageEvent, StudentPackage } from "@/types/models";
import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function useStudentPackages(studentId?: string) {
  return useQuery({
    queryKey: ["student-packages", studentId],
    enabled: !!studentId,
    queryFn: async () =>
      (
        await apiPrivate.get<StudentPackage[]>(
          `/student-packages?studentId=${studentId}`,
        )
      ).data,
  });
}

export function usePackageHistory(studentId: string, enabled = true) {
  return useQuery({
    queryKey: ["package-history", studentId],
    enabled,
    queryFn: async () =>
      (
        await apiPrivate.get<PackageEvent[]>(
          `/student-packages/history?studentId=${studentId}`,
        )
      ).data,
  });
}

// O que a tela manda ao atribuir ou ajustar: datas "AAAA-MM-DD"
export type PackageValues = {
  planId: string;
  startedAt: string;
  expiresAt: string;
  creditsRemaining: number;
  price: number;
};

// Pacote mexe nos créditos da lista de alunos, da ficha e no histórico
const refresh = (qc: QueryClient, studentId: string) =>
  Promise.all(
    [
      ["student-packages", studentId],
      ["package-history", studentId],
      ["student-record", studentId],
      ["students"],
    ].map((queryKey) => qc.invalidateQueries({ queryKey })),
  );

export function useAssignPackage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PackageValues & { studentId: string }) =>
      apiPrivate.post("/student-packages", data),
    onSuccess: (_res, vars) => refresh(qc, vars.studentId),
  });
}

export function useAdjustPackage(studentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: PackageValues & { id: string; updatedAt: string }) =>
      apiPrivate.patch(`/student-packages/${id}`, data),
    // Recusado porque mudou no meio: recarrega para a pessoa conferir os números novos
    onSettled: () => refresh(qc, studentId),
  });
}

export function useCancelPackage(studentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPrivate.delete(`/student-packages/${id}`),
    onSuccess: () => refresh(qc, studentId),
  });
}
