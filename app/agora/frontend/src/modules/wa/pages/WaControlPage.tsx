import { useMemo } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import QRCode from "react-qr-code";
import { Bot, Clock3, LogOut, PauseCircle, PlayCircle, QrCode, RefreshCw, Wrench } from "lucide-react";
import { hasFeature } from "@/auth/access";
import { useSession } from "@/context/SessionContext";
import { useWaDashboard } from "../hooks/useWaDashboard";

const relativeTimeFormatter = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const relativeTime = (value?: string | null) => {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return relativeTimeFormatter.format(date);
};

const formatDuration = (ms?: number | null) => {
  if (!ms || ms <= 0) return "--";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  return `${minutes}m ${seconds}s`;
};

export default function WaControlPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const requestedSessionId = useMemo(() => {
    const raw = searchParams.get("sessionId");
    const normalized = raw?.trim();
    return normalized ? normalized : undefined;
  }, [searchParams]);
  const requestedTenantId = useMemo(() => {
    const raw = searchParams.get("tenantId");
    const normalized = raw?.trim();
    return normalized ? normalized : undefined;
  }, [searchParams]);

  const { user } = useSession();
  const canManageBot = hasFeature(user, "botControl");

  const {
    estado,
    stats,
    config,
    sessions,
    selectedSessionId,
    qrImage,
    qrData,
    qrStatus,
    logs,
    available,
    connected,
    socketPhase,
    reconnectAttempt,
    lastSyncAt,
    generarQr,
    reiniciar,
    cerrarSesion,
    setAutomationPaused,
    seleccionarSesion,
  } = useWaDashboard(requestedSessionId);

  const handleSessionChange = (nextSessionId: string) => {
    seleccionarSesion(nextSessionId);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("sessionId", nextSessionId);
    if (requestedTenantId) {
      nextParams.set("tenantId", requestedTenantId);
    } else {
      nextParams.delete("tenantId");
    }

    navigate(
      {
        pathname: location.pathname,
        search: `?${nextParams.toString()}`,
      },
      { replace: true },
    );
  };

  const visibleSessions = useMemo(() => {
    if (!requestedTenantId) return sessions;
    return sessions.filter((session) => session.tenantId === requestedTenantId);
  }, [requestedTenantId, sessions]);

  const estatus = useMemo(() => {
    if (!available) return { label: "No disponible", color: "bg-muted-foreground" };
    if (estado?.conexion === "open") return { label: "Conectado", color: "bg-foreground" };
    return { label: "Desconectado", color: "bg-muted-foreground" };
  }, [available, estado?.conexion]);

  const socketDetail = useMemo(() => {
    if (!available) return "Sin endpoint WA";
    if (socketPhase === "connecting") return "Conectando...";
    if (socketPhase === "reconnecting")
      return reconnectAttempt > 0 ? `Reconectando (intento ${reconnectAttempt})` : "Reconectando...";
    if (socketPhase === "connected") return connected ? "Socket activo" : "Socket conectado";
    return connected ? "Socket activo" : "Socket sin conexión";
  }, [available, connected, reconnectAttempt, socketPhase]);

  const activeSession = useMemo(() => {
    const source = visibleSessions.length > 0 ? visibleSessions : sessions;
    const byRequested = source.find((session) => session.sessionId === requestedSessionId);
    if (byRequested) return byRequested;
    return (
      source.find((session) => session.sessionId === selectedSessionId) ??
      source.find((session) => session.isDefault) ??
      source[0] ??
      null
    );
  }, [requestedSessionId, selectedSessionId, sessions, visibleSessions]);

  const tiempoConectadoMs = useMemo(() => {
    if (estado?.conexion !== "open") return 0;
    if (typeof estado?.connectedDurationMs === "number" && estado.connectedDurationMs > 0) {
      return estado.connectedDurationMs;
    }
    if (estado?.connectedSince) {
      const connectedAt = new Date(estado.connectedSince).getTime();
      if (!Number.isNaN(connectedAt)) {
        return Math.max(0, Date.now() - connectedAt);
      }
    }
    return 0;
  }, [estado?.conexion, estado?.connectedDurationMs, estado?.connectedSince]);

  return (
    <section className="space-y-8 text-foreground">

      {/* ── Header ── */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Control operativo del bot</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Estado, QR, controles y trazas recientes del servicio wa-backend.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-full border border-border bg-input px-3 py-1">
              Sesión activa: {activeSession?.sessionId || requestedSessionId || "default"}
            </span>
            {activeSession?.isDefault ? (
              <span className="rounded-full border border-border bg-muted px-3 py-1 text-foreground">
                Predeterminada
              </span>
            ) : null}
            {activeSession?.tenantId ? (
              <span className="rounded-full border border-border bg-input px-3 py-1">
                Tenant: {activeSession.tenantId}
              </span>
            ) : null}
          </div>
          {visibleSessions.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <label className="flex min-w-[18rem] items-center gap-2 rounded-lg border border-border bg-input px-3 py-2 text-xs text-muted-foreground">
                <span className="shrink-0 font-semibold uppercase tracking-wide">Sesión</span>
                <select
                  className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
                  value={activeSession?.sessionId || requestedSessionId || selectedSessionId || ""}
                  onChange={(e) => void handleSessionChange(e.target.value)}
                >
                  {visibleSessions.map((session) => (
                    <option key={session.sessionId} value={session.sessionId}>
                      {session.sessionId}
                      {session.isDefault ? " · predeterminada" : ""}
                      {session.phase ? ` · ${session.phase}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {requestedTenantId || activeSession?.tenantId ? (
                <span className="rounded-full border border-border bg-input px-3 py-1 text-xs text-muted-foreground">
                  {requestedTenantId || activeSession?.tenantId}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-full border border-border bg-input px-4 py-2 text-sm text-foreground self-start xl:self-auto xl:shrink-0">
          <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${estatus.color}`} />
          <span>{estatus.label}</span>
          <span className="text-muted-foreground">/</span>
          <span className="text-muted-foreground">{socketDetail}</span>
          {lastSyncAt ? <span className="text-muted-foreground">· sync {relativeTime(lastSyncAt)}</span> : null}
        </div>
      </div>

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 gap-y-5 border-b border-border pb-6 xl:grid-cols-4 xl:divide-x xl:divide-border xl:gap-0">
        {[
          { label: "Número vinculado", value: estado?.numero ? `+${estado.numero}` : "Esperando", Icon: Bot, sub: null },
          { label: "Msj. recibidos",   value: String(stats?.mensajesRecibidos ?? 0), Icon: Bot, sub: null },
          { label: "Msj. enviados",    value: String(stats?.mensajesEnviados ?? 0),  Icon: Bot, sub: null },
          { label: "Tiempo conectado", value: formatDuration(tiempoConectadoMs),      Icon: Clock3,
            sub: `Último: ${relativeTime(stats?.ultimoMensaje ?? estado?.ultimoMensaje)}` },
        ].map(({ label, value, Icon, sub }) => (
          <div key={label} className="xl:px-6 first:xl:pl-0 last:xl:pr-0">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="text-xs">{label}</span>
            </div>
            <div className="mt-1.5 text-2xl font-bold text-foreground">{value}</div>
            {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
          </div>
        ))}
      </div>

      {qrStatus ? (
        <p className="text-sm text-muted-foreground">{qrStatus.message}</p>
      ) : null}

      {/* ── Controles + aside ── */}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">

        {/* Controles */}
        <div>
          <div className="mb-5">
            <h2 className="text-base font-bold text-foreground">Controles</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {canManageBot
                ? "Control total sobre las acciones del bot."
                : "Acceso informativo — acciones bloqueadas."}
            </p>
          </div>

          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAutomationPaused(!(config?.automationPaused === true))}
              disabled={!canManageBot}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-input disabled:cursor-not-allowed disabled:opacity-40"
            >
              {config?.automationPaused
                ? <PlayCircle className="h-4 w-4" />
                : <PauseCircle className="h-4 w-4" />}
              {config?.automationPaused ? "Reanudar" : "Pausar"}
            </button>

            <button type="button" onClick={generarQr} disabled={!canManageBot}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-40">
              <QrCode className="h-4 w-4" /> Generar QR
            </button>

            <button type="button" onClick={reiniciar} disabled={!canManageBot}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-40">
              <RefreshCw className="h-4 w-4" /> Reiniciar
            </button>

            <button type="button" onClick={cerrarSesion} disabled={!canManageBot}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-40">
              <LogOut className="h-4 w-4" /> Cerrar sesión
            </button>
          </div>
        </div>

        {/* Aside: QR + Actividad */}
        <div className="space-y-6">

          {/* QR */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <QrCode className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-base font-bold text-foreground">QR de vinculación</h2>
            </div>
            {qrImage ? (
              <div className="space-y-3 text-center">
                <img src={qrImage} alt="QR WhatsApp" className="mx-auto w-full max-w-[240px] rounded-xl bg-white p-3" />
                <p className="text-xs text-muted-foreground">
                  WhatsApp › Dispositivos vinculados › Vincular dispositivo.
                </p>
              </div>
            ) : qrData ? (
              <div className="space-y-3 text-center">
                <div className="mx-auto inline-flex rounded-xl bg-white p-3">
                  <QRCode value={qrData} size={240} />
                </div>
                <p className="text-xs text-muted-foreground">
                  WhatsApp › Dispositivos vinculados › Vincular dispositivo.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No hay QR activo en este momento.</p>
            )}
          </div>

          {/* Actividad reciente */}
          <div className="border-t border-border pt-5">
            <div className="flex items-center gap-2 mb-3">
              <Wrench className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-base font-bold text-foreground">Actividad reciente</h2>
            </div>
            {logs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-2">Aún no hay eventos del panel.</p>
            ) : (
              <div className="divide-y divide-border">
                {logs.slice(0, 10).map((log) => (
                  <div key={log.id} className="py-3">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className={`font-medium ${
                        log.type === "error" ? "text-destructive" : "text-foreground"
                      }`}>
                        {log.type}
                      </span>
                      <span className="text-muted-foreground">{relativeTime(log.timestamp)}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-foreground">{log.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </section>
  );
}
