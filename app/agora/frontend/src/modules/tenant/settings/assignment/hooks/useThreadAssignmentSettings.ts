import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  actualizarThreadAssignmentSettings,
  obtenerThreadAssignmentSettings,
} from "@/modules/tenant/settings/services/settingsService";
import type {
  ThreadAssignmentScheduleEntry,
  ThreadAssignmentSettings,
} from "@/modules/tenant/settings/types/settings";

export type UpdateThreadAssignmentSettingsFn = <K extends keyof ThreadAssignmentSettings>(
  key: K,
  value: ThreadAssignmentSettings[K],
) => void;

const emptySettings: ThreadAssignmentSettings = {
  id: 1,
  mode: "round_robin",
  assignment_scope: "by_phone_access",
  allow_reassignment: true,
  auto_assign_on_human: true,
  sticky_assignment: false,
  timezone: "America/Santiago",
  max_open_threads_per_user: null,
  queue_warning_minutes: 10,
  queue_critical_minutes: 30,
  updated_at: "",
  schedule: [],
};

const threadAssignmentSettingsKey = ["settings", "thread-assignment"] as const;

export function useThreadAssignmentSettings() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Partial<ThreadAssignmentSettings>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading: loading, error: loadError } = useQuery({
    queryKey: threadAssignmentSettingsKey,
    queryFn: obtenerThreadAssignmentSettings,
  });

  const settings = useMemo<ThreadAssignmentSettings>(
    () => ({ ...emptySettings, ...(data ?? {}), ...draft }),
    [data, draft],
  );

  const error = actionError ?? (loadError ? ((loadError as Error)?.message || "No se pudo cargar la política") : null);

  const update: UpdateThreadAssignmentSettingsFn = (key, value) => {
    setDraft((prev) => {
      const base = { ...settings, ...prev };
      const next = { ...base, [key]: value };
      if (key === "mode") {
        if (value === "manual" || value === "claim") {
          next.auto_assign_on_human = false;
        } else {
          next.auto_assign_on_human = true;
        }
      }
      return next;
    });
  };

  const { mutateAsync: saveMutation, isPending: saving } = useMutation({
    mutationFn: () => actualizarThreadAssignmentSettings({
      mode: settings.mode,
      assignment_scope: settings.assignment_scope,
      allow_reassignment: settings.allow_reassignment,
      auto_assign_on_human: settings.auto_assign_on_human,
      sticky_assignment: settings.sticky_assignment,
      timezone: settings.timezone,
      max_open_threads_per_user: settings.max_open_threads_per_user,
      queue_warning_minutes: settings.queue_warning_minutes,
      queue_critical_minutes: settings.queue_critical_minutes,
      schedule: settings.schedule,
    }),
    onSuccess: (updated) => {
      qc.setQueryData(threadAssignmentSettingsKey, updated);
      setDraft({});
    },
  });

  const save = async () => {
    setActionError(null);
    try {
      await saveMutation();
    } catch (err) {
      setActionError((err as Error)?.message || "No se pudo guardar la política");
    }
  };

  const addScheduleEntry = (weekday: ThreadAssignmentScheduleEntry["weekday"]) => {
    setDraft((prev) => ({
      ...prev,
      schedule: [
        ...(prev.schedule ?? settings.schedule),
        {
          weekday,
          start_time: "09:00",
          end_time: "18:00",
          is_enabled: true,
        },
      ],
    }));
  };

  const updateScheduleEntry = (
    index: number,
    patch: Partial<ThreadAssignmentScheduleEntry>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      schedule: (prev.schedule ?? settings.schedule).map((entry, currentIndex) =>
        currentIndex === index ? { ...entry, ...patch } : entry,
      ),
    }));
  };

  const removeScheduleEntry = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      schedule: (prev.schedule ?? settings.schedule).filter((_, currentIndex) => currentIndex !== index),
    }));
  };

  return {
    settings,
    loading,
    saving,
    error,
    update,
    save,
    addScheduleEntry,
    updateScheduleEntry,
    removeScheduleEntry,
  };
}
