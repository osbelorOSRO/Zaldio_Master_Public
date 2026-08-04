import React, { useState } from "react";
import { ChevronDown, ChevronUp, Layers, ArchiveRestore } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getThreadStageControl,
  getStageOptions,
  saveStageNote,
  advanceStage,
  executeStageAction,
  unarchiveStage,
  type StageHistoryEntry,
} from "@/services/stageControl.service";
import { StageCardReadOnly, StageCardActive } from "./StageCard";
import { StageOptions } from "./StageOptions";

interface Props {
  sessionId: string;
  /** thread_stage from the thread object — used as initial stage when history is empty */
  stageActual: string;
  /** result from lead_sales_analysis — used to block closing until GANADO or PERDIDO */
  leadResult?: string;
}

export const StageControlPanel: React.FC<Props> = ({ sessionId, stageActual, leadResult }) => {
  const closeBlocked = !leadResult || leadResult === "EN_PROCESO";
  const [open, setOpen] = useState(false);
  const [notaDraft, setNotaDraft] = useState<{ entryKey: string; value: string } | null>(null);
  const [notaSaved, setNotaSaved] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const qc = useQueryClient();

  const {
    data,
    isLoading: isHistorialLoading,
    isError: isHistorialError,
  } = useQuery({
    queryKey: ["stageControl", sessionId],
    queryFn: () => getThreadStageControl(sessionId),
    enabled: open,
    staleTime: 30_000,
  });

  const currentStage = data?.stage_actual ?? stageActual;

  // Active entry: last history entry with status pendiente|nota_guardada
  const activeEntry: StageHistoryEntry | undefined = data?.historial
    .slice()
    .reverse()
    .find((e) => e.status === "pendiente" || e.status === "nota_guardada");
  const activeEntryId = activeEntry?.id ?? null;
  const activeEntryKey = `${sessionId}:${activeEntryId ?? "initial"}`;
  const nota =
    notaDraft?.entryKey === activeEntryKey
      ? notaDraft.value
      : activeEntry?.nota ?? "";

  // All completed entries (not the active one)
  const completedEntries: StageHistoryEntry[] =
    data?.historial.filter(
      (e) =>
        e.status === "avanzado" ||
        e.status === "archivado" ||
        e.status === "cerrado",
    ) ?? [];

  const lastEntry = data?.historial.at(-1);
  const isArchived = lastEntry?.status === "archivado";
  const isCerrado = lastEntry?.status === "cerrado";
  const isClosed = isArchived || isCerrado;

  const optionsEnabled = open && !!activeEntry && activeEntry.status === "nota_guardada";

  const { data: optionsData } = useQuery({
    queryKey: ["stageOptions", activeEntry?.stage ?? currentStage],
    queryFn: () => getStageOptions(activeEntry?.stage ?? currentStage),
    enabled: optionsEnabled,
    staleTime: 60_000,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["stageControl", sessionId] });

  const noteMutation = useMutation({
    mutationFn: () =>
      saveStageNote(sessionId, {
        stage: activeEntry?.stage ?? currentStage,
        nota,
      }),
    onSuccess: () => {
      setNotaSaved(true);
      setSelectedOption(null);
      invalidate();
    },
    onError: (e: Error) => setError(e.message),
  });

  const advanceMutation = useMutation({
    mutationFn: () =>
      advanceStage(sessionId, {
        current_stage: activeEntry?.stage ?? currentStage,
        selected_option: selectedOption!,
        action: "avanzar",
      }),
    onSuccess: () => {
      setNotaDraft(null);
      setNotaSaved(false);
      setSelectedOption(null);
      setError(null);
      invalidate();
    },
    onError: (e: Error) => setError(e.message),
  });

  const actionMutation = useMutation({
    mutationFn: (action: "archivar" | "cerrar") =>
      executeStageAction(sessionId, {
        current_stage: activeEntry?.stage ?? currentStage,
        action,
      }),
    onSuccess: () => {
      setNotaDraft(null);
      setNotaSaved(false);
      setSelectedOption(null);
      setError(null);
      invalidate();
    },
    onError: (e: Error) => setError(e.message),
  });

  const unarchiveMutation = useMutation({
    mutationFn: () => unarchiveStage(sessionId),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (e: Error) => setError(e.message),
  });

  const handleSaveNote = () => {
    setError(null);
    setNotaSaved(false);
    noteMutation.mutate();
  };

  const isWorking =
    noteMutation.isPending || advanceMutation.isPending || actionMutation.isPending || unarchiveMutation.isPending;

  return (
    <div className="border-t border-border pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <Layers size={13} />
          Gestión de etapas
        </span>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          {isHistorialLoading && (
            <p className="text-xs text-muted-foreground">Cargando historial…</p>
          )}
          {isHistorialError && (
            <p className="text-xs text-destructive">Error al cargar historial</p>
          )}

          {/* Completed entries */}
          {completedEntries.map((entry) => (
            <StageCardReadOnly key={entry.id} entry={entry} />
          ))}

          {/* Active entry or initial card */}
          {!isClosed && (
            <>
              <StageCardActive
                stage={activeEntry?.stage ?? currentStage}
                nota={nota}
                saving={noteMutation.isPending}
                saved={notaSaved || activeEntry?.status === "nota_guardada"}
                onNoteChange={(v) => {
	                  setNotaDraft({ entryKey: activeEntryKey, value: v });
                  setNotaSaved(false);
                }}
                onSave={handleSaveNote}
              />

              {optionsEnabled && (
                <StageOptions
                  options={optionsData?.options ?? []}
                  selected={selectedOption}
                  advancing={advanceMutation.isPending || actionMutation.isPending}
                  onSelect={(s) => {
                    setSelectedOption(s);
                    setError(null);
                  }}
                  onAdvance={() => {
                    setError(null);
                    advanceMutation.mutate();
                  }}
                  onArchive={() => actionMutation.mutate("archivar")}
                  onClose={() => actionMutation.mutate("cerrar")}
                  closeBlocked={closeBlocked}
                />
              )}
            </>
          )}

          {/* Archived: allow reopening */}
          {isArchived && !isCerrado && (
            <button
              type="button"
              onClick={() => unarchiveMutation.mutate()}
              disabled={unarchiveMutation.isPending}
              className="flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium border border-border text-foreground hover:bg-muted disabled:opacity-40 transition-colors"
            >
              <ArchiveRestore size={12} />
              {unarchiveMutation.isPending ? "Desarchivando…" : "Desarchivar"}
            </button>
          )}


          {error && (
            <p className="text-xs text-destructive bg-destructive/10 rounded px-2 py-1">{error}</p>
          )}

          {isWorking && (
            <p className="text-xs text-muted-foreground animate-pulse">Procesando…</p>
          )}
        </div>
      )}
    </div>
  );
};
