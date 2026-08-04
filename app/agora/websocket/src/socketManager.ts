import { Server, Socket } from "socket.io";
import { buildTenantDashboardRoom, buildTenantUserRoom, normalizeTenantId } from "./roomNames.js";
import type { DecodedToken } from "./socketAuth.js";
import { logger } from "./logger.js";
import { fetchFcaMqttStatusSnapshot } from "./fcaStatusSnapshot.js";

interface MensajeGlobitoPayload {
  usuario_id: number;
  actorExternalId: string;
  phone?: string;
  contenido: string;
  fecha_envio: string;
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isSafeRoom = (room: string): boolean =>
  /^(usuario_[A-Za-z0-9_-]+|[A-Za-z0-9:_-]{1,255})$/.test(room);

function makeThrottle(maxCalls: number, windowMs: number): () => boolean {
  const timestamps: number[] = [];
  return function (): boolean {
    const now = Date.now();
    while (timestamps.length > 0 && timestamps[0] < now - windowMs) timestamps.shift();
    if (timestamps.length >= maxCalls) return false;
    timestamps.push(now);
    return true;
  };
}

// Estado de conexión del bot
let estadoBot = false;

export const getEstadoBot = () => estadoBot;
export const setEstadoBot = (estado: boolean) => {
  estadoBot = estado;
};

export const handleSocketConnection = async (socket: Socket, io: Server): Promise<void> => {
  // socketAuthMiddleware (io.use) runs before connection and stores decoded in socket.data.
  // This check is a safety net for direct test calls or unexpected middleware bypass.
  const decoded = socket.data?.decoded as DecodedToken | undefined;
  if (!decoded) {
    socket.emit("error", "Token no enviado");
    socket.disconnect();
    return;
  }

  logger.info('Conexión autorizada', {
    requestId: socket.data?.requestId,
    userId: decoded.id,
    tenantId: normalizeTenantId(decoded.tenant_id as string | undefined),
  });

  const tenantId = normalizeTenantId(decoded.tenant_id as string | undefined);
  const ownUserRoom = buildTenantUserRoom(tenantId, decoded.id);
  const tenantDashboardRoom = buildTenantDashboardRoom(tenantId);
  socket.join(tenantDashboardRoom);
  socket.join(ownUserRoom);

  socket.emit("conexion_autorizada", {
    usuario_id: decoded.id,
    tenantId,
    dashboardRoom: tenantDashboardRoom,
    userRoom: ownUserRoom,
  });

  // Empuja el último estado MQTT conocido de cada sesión FCA apenas se
  // conecta el socket — sin esto, el panel solo se entera de cambios que
  // ocurren mientras está mirando, y se pierde cualquier evento anterior.
  void fetchFcaMqttStatusSnapshot().then((statuses) => {
    for (const status of statuses) {
      socket.emit("fcaMqttStatus", status);
    }
  });

  const throttleSetup = makeThrottle(5, 60 * 1000);
  const throttleGlobito = makeThrottle(30, 60 * 1000);

  socket.on("joinRoom", (room: string) => {
    if (!throttleSetup()) {
      socket.emit("error", "Demasiadas solicitudes");
      return;
    }
    if (!isNonEmptyString(room) || !isSafeRoom(room)) {
      socket.emit("error", "Sala inválida");
      return;
    }

    if (room !== ownUserRoom && room !== tenantDashboardRoom) {
      socket.emit("error", "No autorizado para unirse a esa sala");
      return;
    }

    socket.join(room);
    logger.debug('Socket unido a sala', { requestId: socket.data?.requestId, room });
  });

  const joinUserRoom = (usuarioId: number | string, rol?: string) => {
    const sala = buildTenantUserRoom(tenantId, usuarioId);
    socket.join(sala);
    logger.debug('Usuario unido a sala', { requestId: socket.data?.requestId, sala, rol });
  };

  socket.on("conectar_usuario", ({ usuario_id, rol } = {}) => {
    if (!throttleSetup()) {
      socket.emit("error", "Demasiadas solicitudes");
      return;
    }
    if (!usuario_id) {
      socket.emit("error", "usuario_id requerido");
      return;
    }

    if (String(usuario_id) !== String(decoded.id)) {
      socket.emit("error", "No autorizado para esa sala de usuario");
      return;
    }

    joinUserRoom(decoded.id, rol);
  });

  socket.on("emitirGlobito", (data: MensajeGlobitoPayload) => {
    if (!throttleGlobito()) {
      socket.emit("error", "Demasiadas solicitudes");
      return;
    }
    if (!data?.usuario_id) {
      socket.emit("error", "usuario_id requerido");
      return;
    }

    if (String(data.usuario_id) !== String(decoded.id)) {
      socket.emit("error", "Evento no autorizado");
      return;
    }

    const salaTenant = buildTenantUserRoom(tenantId, data.usuario_id);
    io.to(salaTenant).emit("nuevoMensajeGlobito", { ...data, tenantId });
    logger.debug('Emitido nuevoMensajeGlobito', { requestId: socket.data?.requestId, sala: salaTenant });
  });

  socket.on("disconnect", () => {
    logger.debug('Socket desconectado', { requestId: socket.data?.requestId, socketId: socket.id });
  });
};
