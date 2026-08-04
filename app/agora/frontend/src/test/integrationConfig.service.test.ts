import { describe, expect, it, vi, beforeEach } from "vitest";
import apiClient from "@/lib/apiClient";

vi.mock("@/lib/apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

vi.mock("@/lib/env", () => ({
  env: { apiUrl: "http://localhost:4001" },
}));

import {
  getAllIntegrationConfigs,
  getIntegrationConfig,
  updateIntegrationConfig,
} from "@/services/integrationConfig.service";

const BASE = "http://localhost:4001/api/panel/integration-config";

const CONFIG_FIXTURE = {
  id: 1,
  integration_type: "META_PAGE" as const,
  welcome_enabled: true,
  welcome_text: null,
  simplifica_enabled: false,
  updated_at: "2024-01-01T00:00:00.000Z",
};

const mock = apiClient as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
  patch: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

beforeEach(() => vi.clearAllMocks());

describe("getAllIntegrationConfigs", () => {
  it("retorna la lista de configs cuando la respuesta es ok", async () => {
    mock.get.mockResolvedValueOnce({ data: [CONFIG_FIXTURE] });

    const result = await getAllIntegrationConfigs();

    expect(result).toEqual([CONFIG_FIXTURE]);
    expect(mock.get).toHaveBeenCalledWith(BASE);
  });

  it("lanza error cuando la respuesta falla", async () => {
    mock.get.mockRejectedValueOnce(new Error("network"));

    await expect(getAllIntegrationConfigs()).rejects.toThrow(
      "No se pudo cargar la configuración de integraciones",
    );
  });
});

describe("getIntegrationConfig", () => {
  it("retorna la config de un canal específico", async () => {
    mock.get.mockResolvedValueOnce({ data: CONFIG_FIXTURE });

    const result = await getIntegrationConfig("META_PAGE");

    expect(result).toEqual(CONFIG_FIXTURE);
    expect(mock.get).toHaveBeenCalledWith(`${BASE}/META_PAGE`);
  });

  it("lanza error cuando la respuesta falla", async () => {
    mock.get.mockRejectedValueOnce(new Error("network"));

    await expect(getIntegrationConfig("WHATSAPP")).rejects.toThrow(
      "No se pudo cargar la config de WHATSAPP",
    );
  });
});

describe("updateIntegrationConfig", () => {
  it("envía PATCH y retorna la config actualizada", async () => {
    const updated = { ...CONFIG_FIXTURE, simplifica_enabled: true };
    mock.patch.mockResolvedValueOnce({ data: updated });

    const result = await updateIntegrationConfig("META_PAGE", { simplifica_enabled: true });

    expect(result.simplifica_enabled).toBe(true);
    expect(mock.patch).toHaveBeenCalledWith(`${BASE}/META_PAGE`, { simplifica_enabled: true });
  });

  it("lanza error cuando la respuesta falla", async () => {
    mock.patch.mockRejectedValueOnce(new Error("network"));

    await expect(
      updateIntegrationConfig("FCA", { welcome_enabled: false }),
    ).rejects.toThrow("No se pudo actualizar la config de FCA");
  });
});
