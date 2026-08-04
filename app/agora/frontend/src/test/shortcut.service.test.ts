import { vi, describe, it, expect, beforeEach } from "vitest";
import apiClient from "@/lib/apiClient";

vi.mock("@/lib/apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

import {
  fetchShortcuts,
  fetchShortcut,
  createShortcut,
  updateShortcut,
  deleteShortcut,
} from "@/services/shortcut.service";

const mock = apiClient as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

beforeEach(() => vi.clearAllMocks());

// ─── fetchShortcuts ───────────────────────────────────────────────────────────

describe("fetchShortcuts", () => {
  it("GET /api/panel/shortcuts y devuelve la lista de atajos", async () => {
    const shortcuts = [{ uuid: "abc", atajo: "/hola", texto: "Hola, ¿cómo te puedo ayudar?" }];
    mock.get.mockResolvedValueOnce({ data: shortcuts });
    const result = await fetchShortcuts();
    expect(result).toEqual(shortcuts);
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("/api/panel/shortcuts");
  });

  it("lanza error si la respuesta falla", async () => {
    mock.get.mockRejectedValueOnce(new Error("network"));
    await expect(fetchShortcuts()).rejects.toThrow("Error al obtener atajos");
  });
});

// ─── fetchShortcut ────────────────────────────────────────────────────────────

describe("fetchShortcut", () => {
  it("GET /api/panel/shortcuts/:uuid y devuelve el atajo", async () => {
    const shortcut = { uuid: "abc", atajo: "/hola", texto: "Hola!" };
    mock.get.mockResolvedValueOnce({ data: shortcut });
    const result = await fetchShortcut("abc");
    expect(result.uuid).toBe("abc");
    const url = mock.get.mock.calls[0][0] as string;
    expect(url).toContain("/api/panel/shortcuts/abc");
  });

  it("lanza error si el atajo no existe", async () => {
    mock.get.mockRejectedValueOnce(new Error("network"));
    await expect(fetchShortcut("no-existe")).rejects.toThrow("Atajo no encontrado");
  });
});

// ─── createShortcut ───────────────────────────────────────────────────────────

describe("createShortcut", () => {
  it("POST /api/panel/shortcuts con los datos del atajo y devuelve el creado", async () => {
    const dto = { atajo: "/bienvenida", texto: "Bienvenido, ¿en qué te ayudo?" };
    const created = { uuid: "xyz", ...dto };
    mock.post.mockResolvedValueOnce({ data: created });
    const result = await createShortcut(dto);
    expect(result.uuid).toBe("xyz");
    const [url, body] = mock.post.mock.calls[0] as [string, unknown];
    expect(url).toContain("/api/panel/shortcuts");
    expect(body).toEqual(dto);
  });

  it("lanza error si la creación falla", async () => {
    mock.post.mockRejectedValueOnce(new Error("network"));
    await expect(
      createShortcut({ atajo: "/x", texto: "Y" }),
    ).rejects.toThrow("Error al crear atajo");
  });
});

// ─── updateShortcut ───────────────────────────────────────────────────────────

describe("updateShortcut", () => {
  it("PUT /api/panel/shortcuts/:uuid con los campos actualizados", async () => {
    const updated = { uuid: "abc", atajo: "/nuevo", texto: "Texto nuevo" };
    mock.put.mockResolvedValueOnce({ data: updated });
    const result = await updateShortcut("abc", { texto: "Texto nuevo" });
    expect(result.texto).toBe("Texto nuevo");
    const url = mock.put.mock.calls[0][0] as string;
    expect(url).toContain("/api/panel/shortcuts/abc");
  });

  it("lanza error si la actualización falla", async () => {
    mock.put.mockRejectedValueOnce(new Error("network"));
    await expect(updateShortcut("abc", { texto: "X" })).rejects.toThrow(
      "Error al actualizar atajo",
    );
  });
});

// ─── deleteShortcut ───────────────────────────────────────────────────────────

describe("deleteShortcut", () => {
  it("DELETE /api/panel/shortcuts/:uuid y devuelve el mensaje de confirmación", async () => {
    mock.delete.mockResolvedValueOnce({ data: { message: "Eliminado" } });
    const result = await deleteShortcut("abc");
    expect(result.message).toBe("Eliminado");
    const url = mock.delete.mock.calls[0][0] as string;
    expect(url).toContain("/api/panel/shortcuts/abc");
  });

  it("lanza error si la eliminación falla", async () => {
    mock.delete.mockRejectedValueOnce(new Error("network"));
    await expect(deleteShortcut("abc")).rejects.toThrow("Error al eliminar atajo");
  });
});
