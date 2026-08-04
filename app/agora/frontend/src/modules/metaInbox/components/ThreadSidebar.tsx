import React from "react";
import { Loader2, Search } from "lucide-react";
import type { MetaInboxAssignmentView, MetaInboxThread } from "@/types/metaInbox";
import {
  ATTENTION_MODE_OPTIONS,
  PROVIDER_OPTIONS,
  STATUS_VIEWS,
  type StatusView,
} from "../constants";
import { statusIcon, statusLabel } from "../utils";
import { s } from "../styles";
import { ThreadItem } from "./ThreadItem";

interface Props {
  filteredThreads: MetaInboxThread[];
  totalLoaded: number;
  selectedSessionId: string | null;
  loadingThreads: boolean;
  statusView: StatusView;
  searchQuery: string;
  providerFilter: string;
  attentionFilter: string;
  assignmentView: MetaInboxAssignmentView;
  mobileHidden: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  nowTick: number;
  hasControlAgentes: boolean;
  queueAlertSummary: {
    total: number;
    warning: number;
    critical: number;
  };
  getUnreadCount: (sessionId: string) => number;
  width?: number;
  onStatusChange: (v: StatusView) => void;
  onSearchChange: (v: string) => void;
  onProviderChange: (v: string) => void;
  onAttentionChange: (v: string) => void;
  onAssignmentViewChange: (v: MetaInboxAssignmentView) => void;
  onSelectThread: (sessionId: string) => void;
  onViewDetail: (sessionId: string) => void;
  onLoadMore: () => void;
}

export const ThreadSidebar: React.FC<Props> = ({
  filteredThreads,
  totalLoaded,
  selectedSessionId,
  loadingThreads,
  statusView,
  searchQuery,
  providerFilter,
  attentionFilter,
  assignmentView,
  mobileHidden,
  hasNextPage,
  isFetchingNextPage,
  nowTick,
  hasControlAgentes,
  queueAlertSummary,
  getUnreadCount,
  width,
  onStatusChange,
  onSearchChange,
  onProviderChange,
  onAttentionChange,
  onAssignmentViewChange,
  onSelectThread,
  onViewDetail,
  onLoadMore,
}) => {
  return (
    <section
      className={
        mobileHidden
          ? "hidden"
          : `flex flex-col overflow-y-auto border-r border-border bg-background scrollbar-custom ${width !== undefined ? "shrink-0" : "flex-1 min-w-0"}`
      }
      style={width !== undefined ? { width } : undefined}
    >
      <div className="sticky top-0 z-20 border-b border-border bg-background p-3">
        {hasControlAgentes && (
          <div className="grid grid-cols-3 gap-1">
            {STATUS_VIEWS.map((view) => {
              const Icon = statusIcon(view);
              const active = statusView === view;
              return (
                <button
                  type="button"
                  key={view}
                  onClick={() => onStatusChange(view)}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-md border text-[11px] font-medium transition ${
                    active
                      ? "border-primary bg-secondary text-foreground"
                      : "border-border bg-input text-muted-foreground hover:border-border hover:text-foreground"
                  }`}
                  title={statusLabel(view)}
                  aria-pressed={active}
                  aria-label={statusLabel(view)}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {active && <span>{filteredThreads.length}</span>}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 flex h-9 items-center gap-2 rounded-md border border-border bg-input px-2">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar actor, mensaje, etapa..."
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            aria-label="Buscar conversaciones"
          />
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2">
          <select
            value={providerFilter}
            onChange={(e) => onProviderChange(e.target.value)}
            className="h-8 rounded-md border border-border bg-input px-2 text-xs text-foreground outline-none"
            aria-label="Filtrar por canal"
          >
            <option value="ALL">Todos</option>
            {PROVIDER_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p === "FACEBOOK"
                  ? "Marketplace"
                  : p === "PAGE"
                    ? "Fanpage"
                    : p === "INSTAGRAM"
                      ? "Instagram"
                      : p === "WHATSAPP"
                        ? "WhatsApp"
                        : p}
              </option>
            ))}
          </select>
          <select
            value={attentionFilter}
            onChange={(e) => onAttentionChange(e.target.value)}
            className="h-8 rounded-md border border-border bg-input px-2 text-xs text-foreground outline-none"
            aria-label="Filtrar por modo de atención"
          >
            <option value="ALL">Modos</option>
            {ATTENTION_MODE_OPTIONS.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
          <select
            value={assignmentView}
            onChange={(e) => onAssignmentViewChange(e.target.value as MetaInboxAssignmentView)}
            className="h-8 rounded-md border border-border bg-input px-2 text-xs text-foreground outline-none"
            aria-label="Filtrar por asignación"
          >
            <option value="ALL">Vista</option>
            <option value="MINE">Míos</option>
            <option value="UNASSIGNED">Cola</option>
          </select>
        </div>

        <div className={s.sidebarInfo}>
          {loadingThreads
            ? "Cargando conversaciones..."
            : searchQuery.trim()
              ? `${filteredThreads.length} de ${totalLoaded} coinciden`
              : `${totalLoaded} conversaciones cargadas${hasNextPage ? "+" : ""}`}
        </div>

        {queueAlertSummary.total > 0 && (
          <div className="mt-2 rounded-md border border-border bg-input px-2.5 py-2 text-[11px]">
            <div className="flex items-center justify-between gap-2 text-foreground">
              <span className="font-semibold">Cola humana</span>
              <span>{queueAlertSummary.total}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-[10px]">
              <span className="text-muted-foreground">Realtime</span>
              {queueAlertSummary.warning > 0 && (
                <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-semibold text-foreground">
                  {queueAlertSummary.warning} alerta
                </span>
              )}
              {queueAlertSummary.critical > 0 && (
                <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-semibold text-foreground">
                  {queueAlertSummary.critical} crítica
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {filteredThreads.map((thread) => (
        <ThreadItem
          key={thread.sessionId}
          thread={thread}
          unreadCount={getUnreadCount(thread.sessionId)}
          nowTick={nowTick}
          active={thread.sessionId === selectedSessionId}
          onSelect={() => onSelectThread(thread.sessionId)}
          onViewDetail={() => onViewDetail(thread.sessionId)}
        />
      ))}

      {!loadingThreads && filteredThreads.length === 0 && (
        <div className="px-4 py-8 text-center text-sm text-muted-foreground">
          Sin conversaciones en esta vista
        </div>
      )}

      {hasNextPage && (
        <div className="p-3">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={isFetchingNextPage}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-input px-3 py-2 text-xs text-muted-foreground transition hover:border-border hover:text-foreground disabled:opacity-50"
          >
            {isFetchingNextPage ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Cargando...
              </>
            ) : (
              "Cargar más"
            )}
          </button>
        </div>
      )}
    </section>
  );
};
