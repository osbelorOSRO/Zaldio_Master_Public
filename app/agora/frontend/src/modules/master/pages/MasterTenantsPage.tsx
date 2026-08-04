import { RefreshCw } from "lucide-react";
import { ErrorBanner } from "@/components/ErrorBanner";
import {
  archiveMasterTenant,
  reactivateMasterTenant,
  suspendMasterTenant,
} from "../services/masterTenants.service";
import { TenantsStatsBar } from "./components/TenantsStatsBar";
import { NewAdminCredentialsBanner } from "./components/NewAdminCredentialsBanner";
import { CreateTenantForm } from "./components/CreateTenantForm";
import { TenantsList } from "./components/TenantsList";
import { TenantOperationalPanel } from "./components/TenantOperationalPanel";
import { useMasterTenants } from "./hooks/useMasterTenants";

export default function MasterTenantsPage() {
  const {
    items,
    loading,
    submitting,
    error,
    form,
    lastCreatedAdmin,
    selectedTenantId,
    selectedTenant,
    selectedStatus,
    detailLoading,
    savingPhones,
    creatingSession,
    phoneDrafts,
    sessionForm,
    copiedKey,
    totals,
    sessions,
    phones,
    runtimeUrls,
    runtimeIsConfigured,
    cargar,
    cargarDetalle,
    copyToClipboard,
    updateForm,
    handleCreate,
    applyStatusAction,
    addPhoneDraft,
    updatePhoneDraft,
    removePhoneDraft,
    savePhones,
    createSession,
    runSessionAction,
    setSelectedTenantId,
    setLastCreatedAdmin,
    setSessionForm,
  } = useMasterTenants();

  return (
    <section className="space-y-8 text-foreground">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Tenants</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Catálogo maestro, estado operativo, teléfonos y sesiones WhatsApp por tenant.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargar()}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-input"
        >
          <RefreshCw className="h-4 w-4" />
          Refrescar
        </button>
      </div>

      <TenantsStatsBar totals={totals} />

      <ErrorBanner message={error} className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" />

      {lastCreatedAdmin ? (
        <NewAdminCredentialsBanner
          data={lastCreatedAdmin}
          copiedKey={copiedKey}
          onCopy={copyToClipboard}
          onClose={() => setLastCreatedAdmin(null)}
        />
      ) : null}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <CreateTenantForm form={form} submitting={submitting} onChange={updateForm} onSubmit={handleCreate} />

        <TenantsList
          items={items}
          loading={loading}
          selectedTenantId={selectedTenantId}
          copiedKey={copiedKey}
          onCopy={copyToClipboard}
          onSelect={setSelectedTenantId}
          onSuspend={(tenantId) => void applyStatusAction(suspendMasterTenant, tenantId)}
          onReactivate={(tenantId) => void applyStatusAction(reactivateMasterTenant, tenantId)}
          onArchive={(tenantId) => void applyStatusAction(archiveMasterTenant, tenantId)}
        />
      </div>

      <TenantOperationalPanel
        selectedTenant={selectedTenant}
        selectedTenantId={selectedTenantId}
        selectedStatus={selectedStatus}
        detailLoading={detailLoading}
        onRefreshDetail={() => selectedTenantId && void cargarDetalle(selectedTenantId)}
        runtimeIsConfigured={runtimeIsConfigured}
        runtimeUrls={runtimeUrls}
        sessions={sessions}
        phonesCount={phones.length}
        copiedKey={copiedKey}
        onCopy={copyToClipboard}
        phoneDrafts={phoneDrafts}
        savingPhones={savingPhones}
        onAddPhoneDraft={addPhoneDraft}
        onUpdatePhoneDraft={updatePhoneDraft}
        onRemovePhoneDraft={removePhoneDraft}
        onSavePhones={() => void savePhones()}
        sessionForm={sessionForm}
        creatingSession={creatingSession}
        onSessionFormChange={(patch) => setSessionForm((prev) => ({ ...prev, ...patch }))}
        onCreateSession={createSession}
        onRunSessionAction={(sessionId, command) => void runSessionAction(sessionId, command)}
      />
    </section>
  );
}
