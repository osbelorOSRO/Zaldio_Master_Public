import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listMetaInboxAssignmentCandidates,
  getMetaInboxThreadAssignmentSettings,
} from "@/services/metaInbox.service";
import type { MetaInboxAssignmentCandidate, MetaInboxThread } from "@/types/metaInbox";
import type { ThreadAssignmentSettings } from "@/modules/tenant/settings/types/settings";
import { metaInboxKeys } from "./metaInboxKeys";

interface UseThreadAssignmentParams {
  selectedThread: MetaInboxThread | null;
  canManageAssignments: boolean;
  currentUserId: number | null;
  setError: (message: string | null) => void;
}

/**
 * Estado de asignacion del thread seleccionado: candidatos disponibles,
 * politica vigente (settings), y los booleanos derivados que gobiernan si el
 * agente actual puede tomar/liberar/reasignar manualmente.
 */
export function useThreadAssignment({
  selectedThread,
  canManageAssignments,
  currentUserId,
  setError,
}: UseThreadAssignmentParams) {
  const { data: assignmentCandidates = [] } = useQuery({
    queryKey: metaInboxKeys.assignmentCandidates(selectedThread?.sessionId ?? null),
    queryFn: () => listMetaInboxAssignmentCandidates(selectedThread!.sessionId),
    enabled: canManageAssignments && !!selectedThread?.sessionId,
    staleTime: 60_000,
  });

  const { data: assignmentSettings = null } = useQuery<ThreadAssignmentSettings | null>({
    queryKey: metaInboxKeys.assignmentSettings(),
    queryFn: async () => {
      try {
        return await getMetaInboxThreadAssignmentSettings();
      } catch (err) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : "La política de asignación no está disponible. Habla con el administrador para configurarla.",
        );
        return null;
      }
    },
    enabled: true,
    retry: false,
    staleTime: 60_000,
  });

  const canClaimSelectedThread =
    !!selectedThread &&
    String(selectedThread.attentionMode || "").toUpperCase() === "HUMAN" &&
    !selectedThread.assignedUserId &&
    assignmentSettings?.mode !== "manual";

  const canReleaseSelectedThread =
    !!selectedThread &&
    String(selectedThread.attentionMode || "").toUpperCase() === "HUMAN" &&
    !!selectedThread.assignedUserId &&
    assignmentSettings?.allow_reassignment !== false &&
    (
      canManageAssignments ||
      selectedThread.assignedUserId === currentUserId
    );

  const canManualAssignSelectedThread =
    !!selectedThread &&
    canManageAssignments &&
    String(selectedThread.attentionMode || "").toUpperCase() === "HUMAN" &&
    (
      !selectedThread.assignedUserId ||
      assignmentSettings?.allow_reassignment !== false
    );

  const assignmentUsers = useMemo(
    () =>
      assignmentCandidates
        .map((user: MetaInboxAssignmentCandidate) => ({
          id: user.id,
          label: user.displayName || user.username,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [assignmentCandidates],
  );

  return {
    canClaimSelectedThread,
    canReleaseSelectedThread,
    canManualAssignSelectedThread,
    assignmentUsers,
  };
}
