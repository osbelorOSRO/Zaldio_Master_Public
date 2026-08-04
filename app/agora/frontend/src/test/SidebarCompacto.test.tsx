import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createElement } from "react";
import SidebarCompacto from "@/modules/tenant/layout/components/SidebarCompacto";
import { SidebarProvider } from "@/context/SidebarContext";

vi.mock("@/context/SessionContext", () => ({
  useSession: () => ({
    user: {
      id: 7,
      username: "superadmin",
      rol: "superadmin",
      permisos: ["administracion"],
      features: {
        conversations: true,
        reports: true,
        settings: true,
        botView: true,
        botControl: true,
        scheduleControl: true,
        salesManagement: true,
        socialPostings: true,
        controlEtapas: true,
        superadmin: true,
      },
    },
  }),
}));

vi.mock("@/modules/metaInbox/context/MetaInboxUnreadContext", () => ({
  useMetaInboxUnread: () => ({
    hasUnreadThreads: true,
  }),
}));

function renderSidebar(initialEntries = ["/tenant/home"]) {
  return render(
    createElement(
      MemoryRouter,
      { initialEntries },
      createElement(SidebarProvider, null, createElement(SidebarCompacto)),
    ),
  );
}

describe("SidebarCompacto", () => {
  it("muestra el punto naranja en Threads cuando hay hilos sin leer", () => {
    renderSidebar();
    expect(screen.getByLabelText("Threads con mensajes sin leer")).toBeInTheDocument();
  });
});
