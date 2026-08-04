import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { TenantUserTokenResult } from "../../services/masterTenants.service";

export function TokenModal({ result, onClose }: { result: TenantUserTokenResult; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const token = result.invitationToken ?? result.resetToken ?? result.bypassToken ?? null;
  const label = result.invitationToken
    ? "Token de invitación"
    : result.resetToken
      ? "Token de reset de contraseña"
      : "Token de reset 2FA";

  const copy = () => {
    if (!token) return;
    void navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
        <p className="mb-1 text-sm font-semibold text-foreground">{label}</p>
        <p className="mb-4 text-xs text-muted-foreground">
          {result.message}
          {result.expiresAt && (
            <span className="ml-1">· Expira: {new Date(result.expiresAt).toLocaleString()}</span>
          )}
        </p>
        {token && (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2">
            <span className="flex-1 break-all font-mono text-xs text-foreground">{token}</span>
            <button aria-label="Copiar token"
              type="button"
              onClick={copy}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              {copied ? (
                <Check className="h-4 w-4 text-foreground" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-lg border border-border bg-muted py-2 text-sm text-foreground hover:bg-input"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}
