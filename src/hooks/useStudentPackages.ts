import { apiPrivate } from "@/lib/axios";
import { StudentPackage } from "@/types/models";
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

// Pacote mexe nos créditos da lista de alunos e da ficha
const refresh = (qc: QueryClient, studentId: string) =>
  Promise.all(
    [["student-packages", studentId], ["student-record", studentId], ["students"]].map((queryKey) =>
      qc.invalidateQueries({ queryKey }),
    ),
  );

export function useAssignPackage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { studentId: string; planId: string }) =>
      apiPrivate.post("/student-packages", data),
    onSuccess: (_res, vars) => refresh(qc, vars.studentId),
  });
}

export function useCancelPackage(studentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPrivate.delete(`/student-packages/${id}`),
    onSuccess: () => refresh(qc, studentId),
  });
}
