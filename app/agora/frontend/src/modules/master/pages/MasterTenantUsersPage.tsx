import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Plus, RefreshCw, Users } from "lucide-react";
import { paths } from "@/routing";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useTenantUsers } from "./hooks/useTenantUsers";
import { TokenModal } from "./components/TokenModal";
import { PreregistrarModal } from "./components/PreregistrarModal";
import { TenantUserRow } from "./components/TenantUserRow";

export default function MasterTenantUsersPage() {
  const { id: tenantId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [showPreregistrar, setShowPreregistrar] = useState(false);

  const {
    users,
    loading,
    error,
    load,
    tokenResult,
    setTokenResult,
    actionLoading,
    editingId,
    editForm,
    savingEdit,
    startEdit,
    cancelEdit,
    editField,
    saveEdit,
    resetPassword,
    reset2FA,
    unblock,
    regenerateInvitation,
  } = useTenantUsers(tenantId);

  if (!tenantId) return null;

  return (
    <section className="space-y-6 p-6 text-foreground">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(paths.masterTenants)}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Tenants
        </button>
        <span className="text-muted-foreground">/</span>
        <span className="font-mono text-sm text-foreground">{tenantId}</span>
        <span className="text-muted-foreground">/</span>
        <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <Users className="h-4 w-4 text-muted-foreground" />
          Usuarios
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Gestión de usuarios del tenant — los cambios aplican directamente en la base de datos del tenant.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => setShowPreregistrar(true)}
            className="flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs text-primary hover:bg-primary/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Preregistrar usuario
          </button>
        </div>
      </div>

      {/* Error */}
      <ErrorBanner message={error} />

      {/* Tabla */}
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">ID</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Username</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Nombre</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Apellido</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">RUN</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Teléfono</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Email</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Rol</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Estado</th>
              <th className="px-4 py-2.5 text-xs font-medium text-muted-foreground">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Cargando...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Sin usuarios en este tenant.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <TenantUserRow
                  key={u.id}
                  user={u}
                  actionLoading={actionLoading}
                  onResetPassword={resetPassword}
                  onReset2FA={reset2FA}
                  onUnblock={unblock}
                  onRegenerateInvitation={regenerateInvitation}
                  editing={editingId === u.id}
                  editForm={editingId === u.id ? editForm : null}
                  savingEdit={savingEdit && editingId === u.id}
                  onStartEdit={startEdit}
                  onCancelEdit={cancelEdit}
                  onSaveEdit={(userId) => void saveEdit(userId)}
                  onEditField={editField}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modals */}
      {tokenResult && (
        <TokenModal result={tokenResult} onClose={() => setTokenResult(null)} />
      )}
      {showPreregistrar && (
        <PreregistrarModal
          tenantId={tenantId}
          onClose={() => setShowPreregistrar(false)}
          onDone={(result) => {
            setShowPreregistrar(false);
            setTokenResult(result);
            void load();
          }}
        />
      )}
    </section>
  );
}
