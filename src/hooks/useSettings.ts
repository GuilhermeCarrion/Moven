"use client";

import { apiPrivate } from "@/lib/axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export interface Settings {
  cancelWindowHours: number;
  brandColor: string | null;
  reminderHours: number;
  planExpiryDays: number;
  quietStart: string;
  quietEnd: string;
  templates: {
    id: string;
    name: string;
    durationMin: number;
    capacity: number;
    minCapacity: number;
    active: boolean;
  }[];
  slots: {
    id: string;
    weekday: number;
    time: string;
    active: boolean;
    restricted: boolean;
    professorId: string;
    templateId: string;
    professor: { name: string };
    template: { name: string };
  }[];
}

const KEY = ["settings"];

export function useSettings() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiPrivate.get<Settings>("/settings")).data,
  });
}

// Toda mutação desta tela invalida a mesma query: ela inteira vem de um GET só
function useSettingsMutation<T>(fn: (data: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: KEY }),
        // grade e templates mudam as aulas futuras: a agenda precisa recarregar
        qc.invalidateQueries({ queryKey: ["class-sessions"] }),
      ]),
  });
}

export const useUpdateSettings = () =>
  useSettingsMutation((data: unknown) => apiPrivate.patch("/settings", data));
export const useCreateTemplate = () =>
  useSettingsMutation((data: unknown) =>
    apiPrivate.post("/settings/templates", data),
  );
export const useUpdateTemplate = () =>
  useSettingsMutation(({ id, data }: { id: string; data: unknown }) =>
    apiPrivate.patch(`/settings/templates/${id}`, data),
  );
export const useCreateSlot = () =>
  useSettingsMutation((data: unknown) =>
    apiPrivate.post("/settings/slots", data),
  );
export const useDeleteSlot = () =>
  useSettingsMutation((id: string) =>
    apiPrivate.delete(`/settings/slots/${id}`),
  );
export const useUpdateSlot = () =>
  useSettingsMutation(({ id, data }: { id: string; data: unknown }) =>
    apiPrivate.patch(`/settings/slots/${id}`, data),
  );
