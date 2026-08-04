import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockApiClient = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/lib/apiClient", () => ({
  default: mockApiClient,
}));

import {
  actualizarThreadAssignmentSettings,
  obtenerThreadAssignmentSettings,
} from "@/modules/tenant/settings/services/settingsService";

describe("settingsService thread assignment", () => {
  beforeEach(() => {
    mockApiClient.get.mockReset();
    mockApiClient.patch.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("consulta la politica de asignacion actual", async () => {
    mockApiClient.get.mockResolvedValueOnce({
      data: {
        mode: "round_robin",
        assignment_scope: "by_phone_access",
        timezone: "America/Santiago",
        schedule: [],
      },
    });

    const result = await obtenerThreadAssignmentSettings();

    expect(result.mode).toBe("round_robin");
    expect(mockApiClient.get).toHaveBeenCalledWith(
      expect.stringContaining("/api/panel/settings/thread-assignment"),
    );
  });

  it("actualiza la politica de asignacion", async () => {
    mockApiClient.patch.mockResolvedValueOnce({
      data: {
        mode: "claim",
        assignment_scope: "all_agents",
        timezone: "America/Bogota",
        schedule: [{ weekday: 1, start_time: "09:00", end_time: "18:00", is_enabled: true }],
      },
    });

    const result = await actualizarThreadAssignmentSettings({
      mode: "claim",
      assignment_scope: "all_agents",
      timezone: "America/Bogota",
      schedule: [{ weekday: 1, start_time: "09:00", end_time: "18:00", is_enabled: true }],
    });

    expect(result.mode).toBe("claim");
    expect(mockApiClient.patch).toHaveBeenCalledWith(
      expect.stringContaining("/api/panel/settings/thread-assignment"),
      expect.objectContaining({
        mode: "claim",
        assignment_scope: "all_agents",
        timezone: "America/Bogota",
      }),
    );
  });
});
