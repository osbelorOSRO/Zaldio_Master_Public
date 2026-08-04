import type { MetaInboxThread } from "@/types/metaInbox";
import type { InboxRealtimePayload } from "../types";
import type { SelectionState } from "./selectionReducer";
import { useThreadAssignment } from "./useThreadAssignment";
import { useThreadMessageActions } from "./useThreadMessageActions";
import { useThreadLifecycleActions } from "./useThreadLifecycleActions";

interface UseThreadActionsParams {
  selectedThread: MetaInboxThread | null;
  mergeThread: (payload: InboxRealtimePayload) => void;
  setError: (message: string | null) => void;
  onSelectionPatch: (patch: Partial<SelectionState>) => void;
  onSelectThread: (thread: MetaInboxThread | null, showDetail?: boolean) => void;
  canManageAssignments: boolean;
  currentUserId: number | null;
}

/**
 * Composicion de todas las acciones sobre el thread seleccionado: mensajeria
 * (useThreadMessageActions), ciclo de vida (useThreadLifecycleActions) y
 * asignacion (useThreadAssignment). Mantiene el mismo shape de retorno que
 * antes del split (ver ARCHITECTURE.md Area 4) para no tocar los componentes
 * que consumen useMetaInbox.
 */
export function useThreadActions({
  selectedThread,
  mergeThread,
  setError,
  onSelectionPatch,
  onSelectThread,
  canManageAssignments,
  currentUserId,
}: UseThreadActionsParams) {
  const assignment = useThreadAssignment({ selectedThread, canManageAssignments, currentUserId, setError });
  const messageActions = useThreadMessageActions({ selectedThread, mergeThread, setError });
  const lifecycleActions = useThreadLifecycleActions({
    selectedThread,
    mergeThread,
    setError,
    onSelectionPatch,
    onSelectThread,
  });

  return {
    ...messageActions,
    ...lifecycleActions,
    canClaimSelectedThread: assignment.canClaimSelectedThread,
    canReleaseSelectedThread: assignment.canReleaseSelectedThread,
    canManualAssignSelectedThread: assignment.canManualAssignSelectedThread,
    assignmentUsers: assignment.assignmentUsers,
  };
}
