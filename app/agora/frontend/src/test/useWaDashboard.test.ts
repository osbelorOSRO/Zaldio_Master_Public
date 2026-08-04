import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useWaDashboard } from "@/modules/wa/hooks/useWaDashboard";

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockSocketOn = vi.fn();
const mockSocketOff = vi.fn();
const mockSocketEmit = vi.fn();
const mockManagerOn = vi.fn();
const mockManagerOff = vi.fn();

const mockSocket = {
  on: mockSocketOn,
  off: mockSocketOff,
  emit: mockSocketEmit,
  connected: false,
  io: { on: mockManagerOn, off: mockManagerOff },
};

const mockGetWaDashboardSocket = vi.fn();
const mockEnsureWaDashboardConnected = vi.fn();
const mockDisconnectWaDashboardSocket = vi.fn();
const mockGetWaDashboardEndpoint = vi.fn();

vi.mock("@/modules/wa/services/waDashboard.service", () => ({
  getWaDashboardSocket: (...a: unknown[]) => mockGetWaDashboardSocket(...a),
  ensureWaDashboardConnected: (...a: unknown[]) => mockEnsureWaDashboardConnected(...a),
  disconnectWaDashboardSocket: (...a: unknown[]) => mockDisconnectWaDashboardSocket(...a),
  getWaDashboardEndpoint: (...a: unknown[]) => mockGetWaDashboardEndpoint(...a),
}));

const findHandler = (event: string) => {
  const calls = mockSocketOn.mock.calls.filter(([e]) => e === event);
  return calls[calls.length - 1]?.[1] as (...args: unknown[]) => void;
};

beforeEach(() => {
  vi.clearAllMocks();
  mockSocket.connected = false;
  mockGetWaDashboardSocket.mockReturnValue(mockSocket);
  mockGetWaDashboardEndpoint.mockReturnValue({ baseUrl: "http://wa.local", socketPath: "/socket.io", uiUrl: "http://wa.local/ui" });
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("useWaDashboard", () => {
  it("available es false si no hay endpoint configurado", () => {
    mockGetWaDashboardEndpoint.mockReturnValue(null);
    const { result } = renderHook(() => useWaDashboard());
    expect(result.current.available).toBe(false);
  });

  it("se suscribe a los eventos del socket y fuerza la conexión al montar", () => {
    renderHook(() => useWaDashboard());
    expect(mockEnsureWaDashboardConnected).toHaveBeenCalledWith(mockSocket);
    for (const event of ["connect", "disconnect", "connect_error", "estadoCompleto", "stats", "config", "sessionSelected", "sessions", "qrImage", "qrData", "qrStatus"]) {
      expect(mockSocketOn).toHaveBeenCalledWith(event, expect.any(Function));
    }
    expect(mockManagerOn).toHaveBeenCalledWith("reconnect_attempt", expect.any(Function));
  });

  it("onConnect marca connected y pide sesiones/stats/estado; con sessionId, selecciona la sesión", () => {
    const { result } = renderHook(() => useWaDashboard("sess-1"));
    act(() => { findHandler("connect")(); });

    expect(result.current.connected).toBe(true);
    expect(result.current.socketPhase).toBe("connected");
    expect(mockSocketEmit).toHaveBeenCalledWith("selectSession", { sessionId: "sess-1" });
    expect(mockSocketEmit).toHaveBeenCalledWith("getSessions");
    expect(mockSocketEmit).toHaveBeenCalledWith("getStats");
    expect(mockSocketEmit).toHaveBeenCalledWith("getEstado");
  });

  it("onDisconnect marca connected en false", () => {
    const { result } = renderHook(() => useWaDashboard());
    act(() => { findHandler("connect")(); });
    act(() => { findHandler("disconnect")("io client disconnect"); });
    expect(result.current.connected).toBe(false);
    expect(result.current.socketPhase).toBe("disconnected");
  });

  it("estadoCompleto actualiza el estado", () => {
    const { result } = renderHook(() => useWaDashboard());
    act(() => { findHandler("estadoCompleto")({ conexion: "conectado", numero: "+56911111111" }); });
    expect(result.current.estado).toEqual({ conexion: "conectado", numero: "+56911111111" });
  });

  it("sessions actualiza la lista de sesiones", () => {
    const { result } = renderHook(() => useWaDashboard());
    act(() => { findHandler("sessions")({ items: [{ sessionId: "s-1" }, { sessionId: "s-2" }] }); });
    expect(result.current.sessions).toHaveLength(2);
  });

  it("qrImage actualiza qrImage y limpia qrData", () => {
    const { result } = renderHook(() => useWaDashboard());
    act(() => { findHandler("qrData")("data:raw"); });
    expect(result.current.qrData).toBe("data:raw");
    act(() => { findHandler("qrImage")("data:image/png;base64,xyz"); });
    expect(result.current.qrImage).toBe("data:image/png;base64,xyz");
    expect(result.current.qrData).toBeNull();
  });

  it("generarQr fuerza la conexión y emite generateQR", () => {
    const { result } = renderHook(() => useWaDashboard());
    act(() => { result.current.generarQr(); });
    expect(mockEnsureWaDashboardConnected).toHaveBeenCalledWith(mockSocket);
    expect(mockSocketEmit).toHaveBeenCalledWith("generateQR");
  });

  it("seleccionarSesion emite selectSession con el id indicado", () => {
    const { result } = renderHook(() => useWaDashboard());
    act(() => { result.current.seleccionarSesion("s-otra"); });
    expect(mockSocketEmit).toHaveBeenCalledWith("selectSession", { sessionId: "s-otra" });
  });

  it("setAutomationPaused emite el flag junto con la sesión activa", () => {
    const { result } = renderHook(() => useWaDashboard("sess-1"));
    act(() => { result.current.setAutomationPaused(true); });
    expect(mockSocketEmit).toHaveBeenCalledWith("setAutomationPaused", { paused: true, sessionId: "sess-1" });
  });

  it("al desmontar, desuscribe los listeners y desconecta el socket", () => {
    const { unmount } = renderHook(() => useWaDashboard());
    unmount();
    expect(mockSocketOff).toHaveBeenCalledWith("connect", expect.any(Function));
    expect(mockManagerOff).toHaveBeenCalledWith("reconnect_attempt", expect.any(Function));
    expect(mockDisconnectWaDashboardSocket).toHaveBeenCalled();
  });
});
