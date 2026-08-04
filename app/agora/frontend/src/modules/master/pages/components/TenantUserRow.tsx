import { KeyRound, Lock, Pencil, RefreshCw, Save, ShieldCheck, X } from "lucide-react";
import type { TenantUser } from "../../services/masterTenants.service";
import type { EditForm } from "../hooks/useTenantUsers";

const NEUTRAL_BADGE = "bg-muted text-foreground border-border";

const ESTADO_BADGE: Record<string, string> = {
  activo:               NEUTRAL_BADGE,
  preregistrado:        NEUTRAL_BADGE,
  invitacion_expirada:  NEUTRAL_BADGE,
  sin_invitacion:       NEUTRAL_BADGE,
  bloqueado:            NEUTRAL_BADGE,
  reset_contraseña:     NEUTRAL_BADGE,
  reset_2fa:            NEUTRAL_BADGE,
};

const EDIT_INPUT_CLS =
  "w-full min-w-[80px] rounded border border-border bg-input px-2 py-1 text-xs text-foreground outline-none focus:border-primary";

/**
 * Claves de `actionLoading` que reconoce esta fila (deben calzar con las que
 * arma `useTenantUsers`: `pw-`, `2fa-`, `unblock-`, `inv-` + user.id).
 */
export function TenantUserRow({
  user,
  actionLoading,
  onResetPassword,
  onReset2FA,
  onUnblock,
  onRegenerateInvitation,
  editing,
  editForm,
  savingEdit,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onEditField,
}: {
  user: TenantUser;
  actionLoading: string | null;
  onResetPassword: (userId: number) => void;
  onReset2FA: (userId: number) => void;
  onUnblock: (userId: number) => void;
  onRegenerateInvitation: (userId: number) => void;
  editing: boolean;
  editForm: EditForm | null;
  savingEdit: boolean;
  onStartEdit: (user: TenantUser) => void;
  onCancelEdit: () => void;
  onSaveEdit: (userId: number) => void;
  onEditField: (field: keyof EditForm, value: string) => void;
}) {
  const busy = !!actionLoading || savingEdit;

  if (editing && editForm) {
    return (
      <tr className="border-t border-border bg-input">
        <td className="px-4 py-3 text-xs text-muted-foreground">{user.id}</td>
        <td className="px-4 py-3">
          <span className="font-mono text-sm font-medium text-foreground">{user.username}</span>
        </td>
        <td className="px-4 py-3">
          <input
            className={EDIT_INPUT_CLS}
            value={editForm.nombre}
            onChange={(e) => onEditField("nombre", e.target.value)}
            placeholder="Nombre"
            aria-label="Nombre"
          />
        </td>
        <td className="px-4 py-3">
          <input
            className={EDIT_INPUT_CLS}
            value={editForm.apellido}
            onChange={(e) => onEditField("apellido", e.target.value)}
            placeholder="Apellido"
            aria-label="Apellido"
          />
        </td>
        <td className="px-4 py-3">
          <input
            className={EDIT_INPUT_CLS}
            value={editForm.run}
            onChange={(e) => onEditField("run", e.target.value)}
            placeholder="RUN"
            aria-label="RUN"
          />
        </td>
        <td className="px-4 py-3">
          <input
            className={EDIT_INPUT_CLS}
            value={editForm.telefono}
            onChange={(e) => onEditField("telefono", e.target.value)}
            placeholder="Teléfono"
            aria-label="Teléfono"
          />
        </td>
        <td className="px-4 py-3">
          <input
            className={EDIT_INPUT_CLS}
            value={editForm.email}
            onChange={(e) => onEditField("email", e.target.value)}
            placeholder="Email"
            aria-label="Email"
          />
        </td>
        <td className="px-4 py-3 text-sm text-muted-foreground">{user.rol?.nombre ?? "—"}</td>
        <td className="px-4 py-3">
          <span
            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${ESTADO_BADGE[user.estado] ?? "border-border text-muted-foreground"}`}
          >
            {user.estado.replace(/_/g, " ")}
          </span>
        </td>
        <td className="px-4 py-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSaveEdit(user.id)}
              disabled={busy}
              title="Guardar"
              className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
            >
              <Save className="h-3 w-3" />
              {savingEdit ? "..." : "Guardar"}
            </button>
            <button aria-label="Cancelar"
              type="button"
              onClick={onCancelEdit}
              disabled={savingEdit}
              title="Cancelar"
              className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              <X className="h-3 w-3" />
              Cancelar
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-t border-border hover:bg-muted/30">
      <td className="px-4 py-3 text-xs text-muted-foreground">{user.id}</td>
      <td className="px-4 py-3">
        <span className="font-mono text-sm font-medium text-foreground">{user.username}</span>
      </td>
      <td className="px-4 py-3 text-sm text-foreground">
        {user.nombre || <span className="text-muted-foreground">—</span>}
      </td>
      <td className="px-4 py-3 text-sm text-foreground">
        {user.apellido || <span className="text-muted-foreground">—</span>}
      </td>
      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{user.run || "—"}</td>
      <td className="px-4 py-3 text-xs text-muted-foreground">{user.telefono || "—"}</td>
      <td className="px-4 py-3 text-xs text-muted-foreground">{user.email || "—"}</td>
      <td className="px-4 py-3 text-xs text-muted-foreground">{user.rol?.nombre ?? "—"}</td>
      <td className="px-4 py-3">
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${ESTADO_BADGE[user.estado] ?? "border-border text-muted-foreground"}`}
        >
          {user.estado.replace(/_/g, " ")}
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onStartEdit(user)}
            disabled={busy}
            title="Editar"
            className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
          >
            <Pencil className="h-3 w-3" />
            Editar
          </button>
          {user.estado === "activo" && (
            <>
              <button
                type="button"
                onClick={() => onResetPassword(user.id)}
                disabled={busy}
                title="Reset contraseña"
                className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <KeyRound className="h-3 w-3" />
                {actionLoading === `pw-${user.id}` ? "..." : "Reset PW"}
              </button>
              <button
                type="button"
                onClick={() => onReset2FA(user.id)}
                disabled={busy}
                title="Reset 2FA"
                className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <ShieldCheck className="h-3 w-3" />
                {actionLoading === `2fa-${user.id}` ? "..." : "Reset 2FA"}
              </button>
            </>
          )}
          {user.estado === "bloqueado" && (
            <button
              type="button"
              onClick={() => onUnblock(user.id)}
              disabled={busy}
              className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
            >
              <Lock className="h-3 w-3" />
              {actionLoading === `unblock-${user.id}` ? "..." : "Desbloquear"}
            </button>
          )}
          {["preregistrado", "invitacion_expirada", "sin_invitacion"].includes(user.estado) && (
            <button
              type="button"
              onClick={() => onRegenerateInvitation(user.id)}
              disabled={busy}
              className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" />
              {actionLoading === `inv-${user.id}` ? "..." : "Regenerar inv."}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
