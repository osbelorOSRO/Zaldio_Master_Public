import { describe, it, expect, vi, beforeEach } from "vitest";
import { toast } from "@/components/toast";
import { notificarExito, notificarError, mensajeError } from "@/utils/notificaciones";

vi.mock("@/components/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("notificarExito", () => {
  it("llama toast.success con el mensaje", () => {
    notificarExito("operación exitosa");
    expect(toast.success).toHaveBeenCalledWith("operación exitosa");
  });
});

describe("notificarError", () => {
  it("llama toast.error con el mensaje", () => {
    notificarError("algo falló");
    expect(toast.error).toHaveBeenCalledWith("algo falló");
  });
});

describe("mensajeError", () => {
  it("extrae response.data.message de un error Axios-like", () => {
    const err = { response: { data: { message: "El paquete no puede aprobarse aún" } } };
    expect(mensajeError(err, "fallback")).toBe("El paquete no puede aprobarse aún");
  });

  it("usa e.message si no hay response.data.message", () => {
    const err = new Error("conexión rechazada");
    expect(mensajeError(err, "fallback")).toBe("conexión rechazada");
  });

  it("usa el fallback si response.data.message está vacío", () => {
    const err = { response: { data: { message: "" } } };
    expect(mensajeError(err, "fallback")).toBe("fallback");
  });

  it("usa el fallback si no hay data en response", () => {
    const err = { response: {} };
    expect(mensajeError(err, "fallback")).toBe("fallback");
  });

  it("usa el fallback si response no es objeto", () => {
    const err = { response: "cadena" };
    expect(mensajeError(err, "fallback")).toBe("fallback");
  });

  it("usa el fallback si el error es null", () => {
    expect(mensajeError(null, "fallback")).toBe("fallback");
  });

  it("usa el fallback si el error es un string", () => {
    expect(mensajeError("error string", "fallback")).toBe("fallback");
  });

  it("usa el fallback si response.data.message no es string", () => {
    const err = { response: { data: { message: 42 } } };
    expect(mensajeError(err, "fallback")).toBe("fallback");
  });
});
