import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useNotificationRealtime } from "@/context/realtime/useNotificationRealtime";
import { useQueueSupervisionRealtime } from "@/modules/tenant/settings/supervision/realtime/useQueueSupervisionRealtime";

const mockConnectSocket = vi.fn();
const mockSocketOn = vi.fn();
const mockSocketOff = vi.fn();
const mockSocketEmit = vi.fn();
const mockPlay = vi.fn().mockResolvedValue(undefined);

vi.mock("@/services/socket", () => ({
  connectSocket: () => mockConnectSocket(),
  getSocket: () => ({
    on: mockSocketOn,
    off: mockSocketOff,
    emit: mockSocketEmit,
  }),
  onMetaInboxThreadUpsert: (cb: unknown) => mockSocketOn("metaInboxThreadUpsert", cb),
  offMetaInboxThreadUpsert: (cb?: unknown) => mockSocketOff("metaInboxThreadUpsert", cb),
  onMetaInboxMessageNew: (cb: unknown) => mockSocketOn("metaInboxMessageNew", cb),
  offMetaInboxMessageNew: (cb?: unknown) => mockSocketOff("metaInboxMessageNew", cb),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "Audio",
    vi.fn().mockImplementation(function AudioMock() {
      return { play: mockPlay };
    }),
  );
});

describe("useNotificationRealtime", () => {
  it("subscribes the logged user to nuevoMensajeGlobito and emits conectar_usuario", () => {
    const onNotification = vi.fn();
    const { unmount } = renderHook(() =>
      useNotificationRealtime({
        loading: false,
        user: {
          id: 7,
          username: "agente",
          nombre: null,
          apellido: null,
          email: null,
          telefono: null,
          rol: "agente",
          permisos: [],
          features: {
            conversations: true,
            reports: false,
            settings: false,
            botView: false,
            botControl: false,
            scheduleControl: false,
            salesManagement: false,
            socialPostings: false,
            controlEtapas: false,
            superadmin: false,
          },
        },
        onNotification,
      }),
    );

    expect(mockConnectSocket).toHaveBeenCalledOnce();
    expect(mockSocketOn).toHaveBeenCalledWith("nuevoMensajeGlobito", expect.any(Function));
    expect(mockSocketEmit).toHaveBeenCalledWith("conectar_usuario", {
      usuario_id: 7,
      rol: "agente",
    });

    const handler = mockSocketOn.mock.calls.find(([event]) => event === "nuevoMensajeGlobito")?.[1] as
      | ((payload: unknown) => void)
      | undefined;
    handler?.({ actorExternalId: "actor-1", contenido: "hola", fecha: "2026-01-01T00:00:00Z" });
    expect(onNotification).toHaveBeenCalledWith({
      actorExternalId: "actor-1",
      contenido: "hola",
      fecha: "2026-01-01T00:00:00Z",
    });
    expect(mockPlay).toHaveBeenCalledOnce();

    unmount();
    expect(mockSocketOff).toHaveBeenCalledWith("nuevoMensajeGlobito", handler);
  });

  it("keeps the socket untouched while session is loading", () => {
    renderHook(() =>
      useNotificationRealtime({
        loading: true,
        user: null,
        onNotification: vi.fn(),
      }),
    );

    expect(mockConnectSocket).not.toHaveBeenCalled();
    expect(mockSocketOn).not.toHaveBeenCalled();
  });
});

describe("useQueueSupervisionRealtime", () => {
  it("subscribes to metaInboxThreadUpsert and delegates refresh", () => {
    const onThreadUpsert = vi.fn();
    const { unmount } = renderHook(() => useQueueSupervisionRealtime({ onThreadUpsert }));

    expect(mockConnectSocket).toHaveBeenCalledOnce();
    expect(mockSocketOn).toHaveBeenCalledWith("metaInboxThreadUpsert", expect.any(Function));
    const handler = mockSocketOn.mock.calls.find(([event]) => event === "metaInboxThreadUpsert")?.[1] as
      | (() => void)
      | undefined;
    handler?.();
    expect(onThreadUpsert).toHaveBeenCalledOnce();

    unmount();
    expect(mockSocketOff).toHaveBeenCalledWith("metaInboxThreadUpsert", handler);
  });
});
