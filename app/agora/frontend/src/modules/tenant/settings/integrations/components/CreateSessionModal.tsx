import { useEffect, useRef, useState } from "react";
import { Save, X } from "lucide-react";
import type { CreateFcaSessionInput } from "@/services/fcaConfig.service";
import { SESSION_KEY_PATTERN } from "../fcaShared";

export function CreateSessionModal({
  onCreate,
  onClose,
  saving,
  error,
}: {
  onCreate: (data: CreateFcaSessionInput) => void;
  onClose: () => void;
  saving: boolean;
  error: string | null;
}) {
  const [sessionKey, setSessionKey] = useState("");
  const [displayName, setDisplayName] = useState("");
  const sessionKeyRef = useRef<HTMLInputElement>(null);

  const keyValid = SESSION_KEY_PATTERN.test(sessionKey);

  useEffect(() => {
    sessionKeyRef.current?.focus();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
        <button aria-label="Cerrar detalle de sesión" type="button" onClick={onClose} className="absolute right-4 top-4 text-muted-foreground hover:text-foreground">
          <X size={16} />
        </button>
        <h2 className="mb-4 text-sm font-black uppercase tracking-[0.3em] text-primary">
          Nueva sesión de Facebook
        </h2>

        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-1" htmlFor="fca-session-key">
              Identificador (session_key) *
            </label>
            <input
              id="fca-session-key"
              ref={sessionKeyRef}
              className="w-full rounded border border-border bg-input px-2 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary"
              value={sessionKey}
              onChange={(e) => setSessionKey(e.target.value.trim().toLowerCase())}
              placeholder="perfil-2"
            />
            {sessionKey && !keyValid && (
              <p className="mt-1 text-[10px] text-destructive">Solo minúsculas, números y guiones.</p>
            )}
          </div>
          <div>
            <label className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-1" htmlFor="fca-display-name">
              Nombre visible
            </label>
            <input
              id="fca-display-name"
              className="w-full rounded border border-border bg-input px-2 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Perfil de ventas 2"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => onCreate({ session_key: sessionKey, display_name: displayName || undefined })}
              disabled={saving || !keyValid}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary bg-primary/10 px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/20 disabled:opacity-40 transition"
            >
              <Save size={12} /> {saving ? "Creando..." : "Crear sesión"}
            </button>
            <button type="button" onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
