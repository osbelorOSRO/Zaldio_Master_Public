import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { preregistrarTenantUsuario, type TenantUserTokenResult } from "../../services/masterTenants.service";
import { tenantUsersKey } from "../hooks/useTenantUsers";

export function PreregistrarModal({
  tenantId,
  onClose,
  onDone,
}: {
  tenantId: string;
  onClose: () => void;
  onDone: (r: TenantUserTokenResult) => void;
}) {
  const qc = useQueryClient();
  const [username, setUsername] = useState("");
  const [rolId, setRolId] = useState(4);
  const [error, setError] = useState<string | null>(null);
  const usernameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    usernameRef.current?.focus();
  }, []);

  const { mutateAsync: preregistrar, isPending: loading } = useMutation({
    mutationFn: () => preregistrarTenantUsuario(tenantId, username.trim(), rolId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tenantUsersKey(tenantId) });
    },
  });

  const submit = async () => {
    if (!username.trim()) return;
    setError(null);
    try {
      const result = await preregistrar();
      onDone(result);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg ?? "Error al preregistrar usuario");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-xl">
        <p className="mb-4 text-sm font-semibold text-foreground">Preregistrar usuario en tenant</p>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="mtu-1">Username</label>
            <input id="mtu-1"
              ref={usernameRef}
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ej: jgonzalez"
              onKeyDown={(e) => e.key === "Enter" && void submit()}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="mtu-2">Rol ID</label>
            <input id="mtu-2"
              type="number"
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              value={rolId}
              onChange={(e) => setRolId(Number(e.target.value))}
              min={1}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              ID del rol en el tenant (superadmin=1, automate=2, supervisor=3, agente=4, admin=5)
            </p>
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-border py-2 text-sm text-muted-foreground hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={loading || !username.trim()}
              className="flex-1 rounded-lg bg-primary py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {loading ? "Creando..." : "Preregistrar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
