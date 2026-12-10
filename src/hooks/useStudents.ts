"use client";

import { apiPrivate } from "@/lib/axios";
import type { ImportStudent } from "@/lib/studentImport";
import { Student } from "@/types/models";
import type { ClassHistory } from "./useStudentHistory";
import type { StudentCredits } from "./useStudentCredits";
import type { GridSlot } from "./useStudentRecurrence";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const KEY = ["students"];

export function useStudents() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiPrivate.get<Student[]>("/students")).data,
  });
}

export function useStudent(id?: string) {
  return useQuery({
    queryKey: ["students", id],
    queryFn: async () =>
      (await apiPrivate.get<Student>(`/students/${id}`)).data,
  });
}

export interface StudentRecord {
  history: ClassHistory[];
  credits: StudentCredits;
  fixed: GridSlot[]; // agenda fixa do aluno
}

export function useStudentRecord(id: string) {
  return useQuery({
    queryKey: ["student-record", id],
    queryFn: async () =>
      (await apiPrivate.get<StudentRecord>(`/students/${id}/record`)).data,
  });
}

export function useCreateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => apiPrivate.post("/students", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

// Importação: a API devolve quantos entraram e quantos já existiam (pulados pelo CPF)
export function useImportStudents() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (students: ImportStudent[]) =>
      (await apiPrivate.post<{ created: number; skipped: number }>("/students/import", students)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useUpdateStudent(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => apiPrivate.patch(`/students/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["students", id] });
    },
  });
}

export function useInactivateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPrivate.delete(`/students/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useReactivateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiPrivate.patch(`/students/${id}`, { active: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

// Exclusão definitiva: a API só aceita inativo e sem histórico (senão devolve o motivo)
export function useDeleteStudentPermanently() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiPrivate.delete(`/students/${id}`, { params: { permanent: 1 } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
