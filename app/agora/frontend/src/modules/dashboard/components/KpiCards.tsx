import React from "react";
import { Users, MessageSquare, UserCheck, Clock, CheckCircle, XCircle } from "lucide-react";
import type { FunnelResult, AvailabilityResult } from "@/services/estadisticas.service";

function fmtMs(ms: number | null) {
  if (ms === null) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
}

interface Props {
  funnel: FunnelResult | null;
  disponibilidad: AvailabilityResult | null;
  loading: boolean;
}

export const KpiCards: React.FC<Props> = ({ funnel, disponibilidad, loading }) => {
  const simplifica = disponibilidad?.simplifica ?? null;
  const simplificaOk = simplifica?.ok_pct ?? null;
  const preOk = disponibilidad?.precheck.ok_pct ?? null;

  const cards = [
    {
      label: "Threads totales",
      value: loading ? "—" : (funnel?.total_threads ?? 0).toLocaleString(),
      sub: "del período",
      Icon: Users,
      alert: false,
    },
    {
      label: "Respondieron",
      value: loading ? "—" : `${funnel?.responded_pct ?? 0}%`,
      sub: `${funnel?.responded ?? 0} threads`,
      Icon: MessageSquare,
      alert: false,
    },
    {
      label: "Llegaron a humano",
      value: loading ? "—" : `${funnel?.reached_human_pct ?? 0}%`,
      sub: `${funnel?.reached_human ?? 0} threads`,
      Icon: UserCheck,
      alert: false,
    },
    {
      label: "T. prom. en cola",
      value: loading ? "—" : fmtMs(funnel?.avg_queue_wait_ms ?? null),
      sub: "hasta asignación humana",
      Icon: Clock,
      alert: false,
    },
    {
      label: "Simplifica",
      value: loading || simplificaOk === null ? "—" : `${simplificaOk}%`,
      sub: simplifica ? `${simplifica.ok} ok · ${simplifica.fail} fallo` : "sin datos",
      Icon: simplificaOk !== null && simplificaOk >= 95 ? CheckCircle : XCircle,
      alert: simplificaOk !== null && simplificaOk < 95,
    },
    {
      label: "Precheck",
      value: loading || preOk === null ? "—" : `${preOk}%`,
      sub: disponibilidad ? `${disponibilidad.precheck.ok} ok · ${disponibilidad.precheck.fail} fallo` : "sin datos",
      Icon: preOk !== null && preOk >= 95 ? CheckCircle : XCircle,
      alert: preOk !== null && preOk < 95,
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
      {cards.map(({ label, value, sub, Icon, alert }) => (
        <div key={label} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-muted-foreground">{label}</p>
            <Icon className={`h-4 w-4 ${alert ? "text-destructive" : "text-muted-foreground"}`} />
          </div>
          <p className={`text-2xl font-bold ${alert ? "text-destructive" : "text-foreground"}`}>{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
        </div>
      ))}
    </div>
  );
};
