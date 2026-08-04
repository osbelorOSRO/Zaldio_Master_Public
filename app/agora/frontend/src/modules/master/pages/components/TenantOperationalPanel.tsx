import { RefreshCw } from "lucide-react";
import type { MasterTenant, MasterTenantSession, MasterTenantStatus } from "../../services/masterTenants.service";
import { TenantStatusCard } from "./TenantStatusCard";
import { TenantPhonesPanel, type PhoneDraft } from "./TenantPhonesPanel";
import { TenantSessionCreateForm, type SessionFormState } from "./TenantSessionCreateForm";
import { TenantSessionsList } from "./TenantSessionsList";
import { TenantSummaryCard, type RuntimeUrlField } from "./TenantSummaryCard";

export type TenantOperationalPanelProps = {
  selectedTenant: MasterTenant | null;
  selectedTenantId: string | null;
  selectedStatus: MasterTenantStatus | null;
  detailLoading: boolean;
  onRefreshDetail: () => void;
  runtimeIsConfigured: boolean;
  runtimeUrls: RuntimeUrlField[];
  sessions: MasterTenantSession[];
  phonesCount: number;
  copiedKey: string | null;
  onCopy: (key: string, value?: string | null) => void;
  phoneDrafts: PhoneDraft[];
  savingPhones: boolean;
  onAddPhoneDraft: () => void;
  onUpdatePhoneDraft: (index: number, patch: Partial<{ phone: string; label: string; sessionId: string }>) => void;
  onRemovePhoneDraft: (index: number) => void;
  onSavePhones: () => void;
  sessionForm: SessionFormState;
  creatingSession: boolean;
  onSessionFormChange: (patch: Partial<SessionFormState>) => void;
  onCreateSession: (event: React.FormEvent) => void;
  onRunSessionAction: (sessionId: string, command: "start" | "restart" | "logout" | "delete") => void;
};

export function TenantOperationalPanel({
  selectedTenant,
  selectedTenantId,
  selectedStatus,
  detailLoading,
  onRefreshDetail,
  runtimeIsConfigured,
  runtimeUrls,
  sessions,
  phonesCount,
  copiedKey,
  onCopy,
  phoneDrafts,
  savingPhones,
  onAddPhoneDraft,
  onUpdatePhoneDraft,
  onRemovePhoneDraft,
  onSavePhones,
  sessionForm,
  creatingSession,
  onSessionFormChange,
  onCreateSession,
  onRunSessionAction,
}: TenantOperationalPanelProps) {
  return (
    <section className="space-y-6 rounded-xl border border-border bg-muted p-5">
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="text-base font-bold">Panel operativo del tenant</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {selectedTenant ? `${selectedTenant.name} · ${selectedTenant.id}` : "Selecciona un tenant para administrar detalle operativo."}
          </p>
        </div>
        {selectedTenantId ? (
          <button
            type="button"
            onClick={onRefreshDetail}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-input"
          >
            <RefreshCw className="h-4 w-4" />
            Refrescar detalle
          </button>
        ) : null}
      </div>

      {!selectedTenantId ? (
        <div className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          No hay tenant seleccionado.
        </div>
      ) : detailLoading ? (
        <div className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          Cargando detalle operativo...
        </div>
      ) : !selectedStatus ? (
        <div className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          No se pudo cargar el detalle del tenant.
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
          <div className="space-y-6">
            <TenantStatusCard status={selectedStatus} runtimeIsConfigured={runtimeIsConfigured} />
            <TenantPhonesPanel
              drafts={phoneDrafts}
              saving={savingPhones}
              onAdd={onAddPhoneDraft}
              onUpdate={onUpdatePhoneDraft}
              onRemove={onRemovePhoneDraft}
              onSave={onSavePhones}
            />
          </div>

          <div className="space-y-6">
            <TenantSessionCreateForm
              form={sessionForm}
              creating={creatingSession}
              onChange={onSessionFormChange}
              onSubmit={onCreateSession}
            />
            <TenantSessionsList
              sessions={sessions}
              fallbackTenantId={selectedStatus.tenant.id}
              onAction={onRunSessionAction}
            />
            <TenantSummaryCard
              status={selectedStatus}
              runtimeUrls={runtimeUrls}
              phonesCount={phonesCount}
              sessionsCount={sessions.length}
              copiedKey={copiedKey}
              onCopy={onCopy}
            />
          </div>
        </div>
      )}
    </section>
  );
}
