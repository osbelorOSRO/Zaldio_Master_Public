import type { MasterTenantCreateResult } from "../../services/masterTenants.service";
import { CopyFieldRow } from "./CopyFieldRow";

export type NewAdminCredentialsBannerProps = {
  data: Pick<MasterTenantCreateResult, "adminUsername" | "invitationToken">;
  copiedKey: string | null;
  onCopy: (key: string, value?: string | null) => void;
  onClose: () => void;
};

export function NewAdminCredentialsBanner({ data, copiedKey, onCopy, onClose }: NewAdminCredentialsBannerProps) {
  return (
    <div className="rounded-xl border border-primary/40 bg-primary/10 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-primary">Tenant creado — credenciales de primer acceso</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Guarda este token ahora. No se vuelve a mostrar.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Cerrar
        </button>
      </div>
      <div className="mt-4 grid gap-2">
        <CopyFieldRow
          label="Usuario admin"
          value={data.adminUsername}
          copyKey="new-admin-username"
          copyLabel="Copiar usuario admin"
          copiedKey={copiedKey}
          onCopy={onCopy}
          help="Nombre de usuario del admin semilla. Usar en la pantalla de registro del tenant."
        />
        <CopyFieldRow
          label="Token invitación"
          value={data.invitationToken}
          copyKey="new-admin-token"
          copyLabel="Copiar token de invitación"
          copiedKey={copiedKey}
          onCopy={onCopy}
          help="Token de un solo uso para completar el registro del admin. Expira en 24 h."
        />
      </div>
    </div>
  );
}
