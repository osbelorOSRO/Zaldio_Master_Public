import { io, type Socket } from "socket.io-client";
import { env } from "@/lib/env";

let waDashboardSocket: Socket | null = null;

export type WaDashboardEndpoint = {
  baseUrl: string;
  socketPath: string;
  uiUrl: string;
};

const normalizeBasePath = (pathname: string): string => {
  if (!pathname || pathname === "/") return "";
  return pathname.replace(/\/+$/, "");
};

export const resolveWaDashboardEndpoint = (
  configuredBaseUrl?: string | null,
  origin?: string,
): WaDashboardEndpoint | null => {
  const browserOrigin =
    origin ||
    (typeof window !== "undefined" ? window.location.origin : undefined);

  const fallbackBaseUrl = browserOrigin
    ? new URL("/wa", browserOrigin).toString()
    : undefined;

  const baseUrl = configuredBaseUrl || fallbackBaseUrl;
  if (!baseUrl) return null;

  const target = browserOrigin
    ? new URL(baseUrl, browserOrigin)
    : new URL(baseUrl);
  const basePath = normalizeBasePath(target.pathname);

  return {
    baseUrl: target.origin,
    socketPath: `${basePath || ""}/socket.io`,
    uiUrl: new URL(`${basePath || ""}/ui`, target.origin).toString(),
  };
};

export const getWaDashboardEndpoint = (): WaDashboardEndpoint | null =>
  resolveWaDashboardEndpoint(env.waPublicUrl);

export const getWaDashboardSocket = (): Socket | null => {
  const endpoint = getWaDashboardEndpoint();

  if (!endpoint) return null;

  if (!waDashboardSocket) {
    waDashboardSocket = io(endpoint.baseUrl, {
      autoConnect: false,
      withCredentials: true,
      path: endpoint.socketPath,
      transports: ["websocket"],
    });
  }

  return waDashboardSocket;
};

export const ensureWaDashboardConnected = (socket: Socket | null): void => {
  if (!socket) return;
  if (!socket.connected) {
    socket.connect();
  }
};

export const connectWaDashboardSocket = (): Socket | null => {
  const socket = getWaDashboardSocket();
  ensureWaDashboardConnected(socket);

  return socket;
};

export const disconnectWaDashboardSocket = (): void => {
  if (!waDashboardSocket) return;
  waDashboardSocket.disconnect();
};
