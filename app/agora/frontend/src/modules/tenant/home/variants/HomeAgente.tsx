import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Bell, ExternalLink, Loader2 } from "lucide-react";
import { getLeads, type LeadRow } from "@/services/leads.service";
import { useNotificaciones } from "@/context/NotificacionContext";
import { routeTo } from "@/routing";
import { ErrorBanner } from "@/components/ErrorBanner";

// ── Helpers (mismos patrones que LeadsPage) ─────────────────────────────────────

const relativeTime = (v?: string | null) => {
  if (!v) return "—";
  const sec = Math.max(1, Math.floor((Date.now() - new Date(v).getTime()) / 1000));
  if (sec < 60) return "hace 1 min";
  const min = Math.floor(sec / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
};

const displayName = (r: LeadRow) =>
  [r.first_name, r.last_name].filter(Boolean).join(" ") ||
  r.display_name ||
  r.actor_external_id.slice(0, 20);

const thCls =
  "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap";
const tdCls = "px-4 py-3 text-sm";

/**
 * Home para agentes (permiso `control_agenda`). Lista enfocada de leads
 * OPEN + HUMAN reutilizando la capa de datos real `getLeads`, más un resumen
 * de notificaciones sin leer desde el contexto global.
 */
export default function HomeAgente() {
  const navigate = useNavigate();
  const { unreadCount } = useNotificaciones();

  const { data, isLoading: loading, error: loadError } = useQuery({
    queryKey: ["leads", "home-agente-open-human"],
    queryFn: () => getLeads({ status: "OPEN", mode: "HUMAN", limit: 50, offset: 0 }),
  });

  const items = data?.items ?? [];
  const error = loadError ? (loadError instanceof Error ? loadError.message : "Error al cargar leads") : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Mi panel</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Leads abiertos en atención humana y tus notificaciones.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Notificaciones sin leer */}
        <aside className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Bell size={18} />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Notificaciones sin leer: {unreadCount}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Mensajes entrantes recientes que aún no has revisado.
              </p>
            </div>
          </div>
        </aside>

        <div className="space-y-5 min-w-0">
          <ErrorBanner message={error} />

          {/* Lista de leads OPEN + HUMAN */}
          <div className="rounded-xl border border-border bg-card">
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">Leads abiertos (humano)</h2>
            </div>
            <div className="overflow-x-auto">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                  <Loader2 size={16} className="animate-spin" /> Cargando leads...
                </div>
              ) : items.length === 0 ? (
                <div className="py-16 text-center text-sm text-muted-foreground">
                  No hay leads abiertos en atención humana.
                </div>
              ) : (
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className={thCls}>Nombre</th>
                      <th className={thCls}>Teléfono</th>
                      <th className={thCls}>Actividad</th>
                      <th className={thCls + " text-right"}>Hilo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {items.map((row) => (
                      <tr key={row.session_id} className="transition-colors hover:bg-muted/30">
                        <td className={tdCls}>
                          <p className="font-semibold text-foreground">{displayName(row)}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.actor_external_id.slice(0, 24)}
                          </p>
                        </td>
                        <td className={tdCls + " font-mono text-xs text-muted-foreground"}>
                          {row.phone || "—"}
                        </td>
                        <td className={tdCls + " whitespace-nowrap text-xs text-muted-foreground"}>
                          {relativeTime(row.last_message_at)}
                        </td>
                        <td className={tdCls}>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(routeTo.metaInboxBySession(row.session_id))
                              }
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-secondary px-2.5 text-xs font-medium text-foreground transition hover:bg-card"
                            >
                              <ExternalLink size={11} />
                              Ver
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
