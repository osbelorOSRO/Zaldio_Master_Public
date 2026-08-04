import { describe, expect, it } from "vitest";
import { resolveWaDashboardEndpoint } from "@/modules/wa/services/waDashboard.service";

describe("resolveWaDashboardEndpoint", () => {
  it("usa same-origin con path /wa por defecto", () => {
    const endpoint = resolveWaDashboardEndpoint(undefined, "https://tenant.agora.app");

    expect(endpoint).toEqual({
      baseUrl: "https://tenant.agora.app",
      socketPath: "/wa/socket.io",
      uiUrl: "https://tenant.agora.app/wa/ui",
    });
  });

  it("respeta un host externo dedicado para wa-backend", () => {
    const endpoint = resolveWaDashboardEndpoint(
      "https://wa.agora.app",
      "https://tenant.agora.app",
    );

    expect(endpoint).toEqual({
      baseUrl: "https://wa.agora.app",
      socketPath: "/socket.io",
      uiUrl: "https://wa.agora.app/ui",
    });
  });

  it("respeta un base path configurado", () => {
    const endpoint = resolveWaDashboardEndpoint(
      "https://tenant.agora.app/wa",
      "https://tenant.agora.app",
    );

    expect(endpoint).toEqual({
      baseUrl: "https://tenant.agora.app",
      socketPath: "/wa/socket.io",
      uiUrl: "https://tenant.agora.app/wa/ui",
    });
  });
});
