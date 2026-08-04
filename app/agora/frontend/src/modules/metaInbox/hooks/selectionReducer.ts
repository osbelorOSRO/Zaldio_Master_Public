import type { MetaInboxThread } from "@/types/metaInbox";
import type { StatusView } from "../constants";

export type SelectionState = {
  selectedSessionId: string | null;
  detailSessionId: string | null;
  chatManuallyClosed: boolean;
  statusView: StatusView;
  selectedThreadSnapshot: MetaInboxThread | null;
};

export type SelectionAction =
  | { type: "patch"; patch: Partial<SelectionState> }
  | { type: "select"; thread: MetaInboxThread | null; showDetail?: boolean }
  | { type: "close" };

export const INITIAL_SELECTION: SelectionState = {
  selectedSessionId: null,
  detailSessionId: null,
  chatManuallyClosed: false,
  statusView: "OPEN",
  selectedThreadSnapshot: null,
};

export function selectionReducer(state: SelectionState, action: SelectionAction): SelectionState {
  switch (action.type) {
    case "patch":
      return { ...state, ...action.patch };
    case "select":
      return {
        ...state,
        chatManuallyClosed: false,
        selectedSessionId: action.thread?.sessionId ?? null,
        detailSessionId: action.showDetail ? action.thread?.sessionId ?? null : state.detailSessionId,
        selectedThreadSnapshot: action.thread,
      };
    case "close":
      return {
        ...state,
        chatManuallyClosed: true,
        selectedSessionId: null,
        detailSessionId: null,
        selectedThreadSnapshot: null,
      };
  }
}
