import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Clock,
  Flame,
  Inbox,
  RefreshCw,
  Users,
} from "lucide-react";
import { getMetaInboxQueueSupervision } from "@/services/metaInbox.service";
import { formatQueueAge } from "@/modules/metaInbox/utils";
import type { QueueSupervisionSnapshot } from "@/types/metaInbox";
import { useQueueSupervisionRealtime } from "./realtime/useQueueSupervisionRealtime";

const levelBadgeCls = (level: "warning" | "critical" | null) =>
  level === "critical" || level === "warning"
    ? "border-border bg-muted text-foreground"
    : "border-border bg-input text-muted-foreground";

const levelLabel = (level: "warning" | "critical" | null) =>
  level === "critical" ? "Crítico" : level === "warning" ? "Alerta" : "En cola";

const channelLabel = (objectType: string | null) => {
  const t = String(objectType || "").toUpperCase();
  if (t === "WHATSAPP") return "WhatsApp";
  if (t === "FACEBOOK") return "Marketplace";
  if (t === "INSTAGRAM") return "Instagram";
  if (t === "PAGE") return "Fanpage";
  return objectType || "—";
};

function SummaryCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon size={14} />
        <span>{label}</span>
      </div>
      <div className="mt-2 text-2xl font-semibold text-foreground">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export default function SupervisionPage() {
  const { data, refetch, isLoading, error, dataUpdatedAt } =
    useQuery<QueueSupervisionSnapshot>({
      queryKey: ["metaInbox", "supervision"],
      queryFn: getMetaInboxQueueSupervision,
      staleTime: 15_000,
    });

  const refreshFromRealtime = useCallback(() => {
    void refetch();
  }, [refetch]);
  useQueueSupervisionRealtime({ onThreadUpsert: refreshFromRealtime });

  if (isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Cargando supervisión…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {(error as Error)?.message || "No se pudo cargar la supervisión"}
        </div>
      </div>
    );
  }

  const { queue, agents, thresholds, slaRunningNow } = data;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Supervisión de cola humana
          </h1>
          <p className="text-sm text-muted-foreground">
            Umbrales del tenant: alerta {thresholds.warningMinutes}m · crítico{" "}
            {thresholds.criticalMinutes}m (tiempo hábil)
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-md border px-2 py-1 text-xs font-medium ${
              slaRunningNow
                ? "border-border bg-muted text-foreground"
                : "border-border bg-input text-muted-foreground"
            }`}
          >
            {slaRunningNow ? "Ventana operativa abierta" : "Fuera de horario"}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-input"
            title={`Actualizado ${new Date(dataUpdatedAt).toLocaleTimeString()}`}
          >
            <RefreshCw size={14} />
            Refrescar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard
          icon={Inbox}
          label="Sin asignar"
          value={queue.total}
          hint="chats esperando agente"
        />
        <SummaryCard
          icon={AlertTriangle}
          label="En alerta"
          value={queue.warning}
        />
        <SummaryCard
          icon={Flame}
          label="En crítico"
          value={queue.critical}
        />
        <SummaryCard
          icon={Users}
          label="Agentes conectados"
          value={agents.connected}
          hint={`${agents.saturated} saturados · ${agents.zeroLoad} sin carga`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-border bg-card">
          <header className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Clock size={16} className="text-muted-foreground" />
            <h2 className="text-sm font-medium text-foreground">
              Cola de espera (mayor espera primero)
            </h2>
          </header>
          {queue.threads.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">
              No hay chats esperando en cola humana sin asignar.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Cliente</th>
                  <th className="px-4 py-2 font-medium">Canal</th>
                  <th className="px-4 py-2 font-medium">Etapa</th>
                  <th className="px-4 py-2 font-medium">Espera hábil</th>
                  <th className="px-4 py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {queue.threads.map((t) => (
                  <tr key={t.sessionId} className="border-t border-border">
                    <td className="px-4 py-2 text-foreground">
                      {t.displayName || t.phone || t.sessionId}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {channelLabel(t.objectType)}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {t.threadStage || "—"}
                    </td>
                    <td className="px-4 py-2 text-foreground">
                      {formatQueueAge(t.queueBusinessAgeMs)}
                      {!t.queueSlaRunning && (
                        <span
                          className="ml-1 text-xs text-muted-foreground"
                          title="SLA pausado fuera de horario operativo"
                        >
                          (pausado)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded-md border px-2 py-1 text-xs font-medium ${levelBadgeCls(t.queueAlertLevel)}`}
                      >
                        {levelLabel(t.queueAlertLevel)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card">
          <header className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Activity size={16} className="text-muted-foreground" />
            <h2 className="text-sm font-medium text-foreground">
              Carga por agente
              {agents.maxOpenThreadsPerUser != null && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  límite {agents.maxOpenThreadsPerUser} por agente
                </span>
              )}
            </h2>
          </header>
          {agents.items.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">
              No hay agentes conectados ni con carga asignada.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Agente</th>
                  <th className="px-4 py-2 font-medium">Conexión</th>
                  <th className="px-4 py-2 font-medium">Carga</th>
                  <th className="px-4 py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {agents.items.map((a) => (
                  <tr key={a.userId} className="border-t border-border">
                    <td className="px-4 py-2 text-foreground">
                      {a.displayName || a.username}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded-md border px-2 py-1 text-xs font-medium ${
                          a.connected
                            ? "border-border bg-muted text-foreground"
                            : "border-border bg-input text-muted-foreground"
                        }`}
                      >
                        {a.connected ? "Conectado" : "Desconectado"}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-foreground">
                      {a.openThreads}
                      {agents.maxOpenThreadsPerUser != null
                        ? ` / ${agents.maxOpenThreadsPerUser}`
                        : ""}
                    </td>
                    <td className="px-4 py-2">
                      {a.saturated ? (
                        <span className="rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium text-foreground">
                          Saturado
                        </span>
                      ) : a.connected && a.openThreads === 0 ? (
                        <span className="rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium text-foreground">
                          Libre
                        </span>
                      ) : (
                        <span className="rounded-md border border-border bg-input px-2 py-1 text-xs font-medium text-muted-foreground">
                          Activo
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
