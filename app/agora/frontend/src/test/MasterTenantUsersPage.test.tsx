import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MasterTenantUsersPage from "@/modules/master/pages/MasterTenantUsersPage";
import type { TenantUser } from "@/modules/master/services/masterTenants.service";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}><MasterTenantUsersPage /></QueryClientProvider>,
  );
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => mockNavigate, useParams: () => ({ id: "tenant-1" }) };
});

const mockListTenantUsuarios = vi.fn();
const mockPreregistrarTenantUsuario = vi.fn();
const mockUpdateTenantUser = vi.fn();
const mockResetTenantUsuarioPassword = vi.fn();
const mockResetTenantUsuario2FA = vi.fn();
const mockDesbloquearTenantUsuario = vi.fn();
const mockRegenerarInvitacionTenantUsuario = vi.fn();

vi.mock("@/modules/master/services/masterTenants.service", () => ({
  listTenantUsuarios: (...a: unknown[]) => mockListTenantUsuarios(...a),
  preregistrarTenantUsuario: (...a: unknown[]) => mockPreregistrarTenantUsuario(...a),
  updateTenantUser: (...a: unknown[]) => mockUpdateTenantUser(...a),
  resetTenantUsuarioPassword: (...a: unknown[]) => mockResetTenantUsuarioPassword(...a),
  resetTenantUsuario2FA: (...a: unknown[]) => mockResetTenantUsuario2FA(...a),
  desbloquearTenantUsuario: (...a: unknown[]) => mockDesbloquearTenantUsuario(...a),
  regenerarInvitacionTenantUsuario: (...a: unknown[]) => mockRegenerarInvitacionTenantUsuario(...a),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeUser = (overrides: Partial<TenantUser> = {}): TenantUser => ({
  id: 1,
  username: "juan.perez",
  nombre: "Juan",
  apellido: "Pérez",
  run: "11111111-1",
  email: "juan@test.cl",
  telefono: "+56911111111",
  rol: { id: 1, nombre: "agente" },
  estado: "activo",
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockListTenantUsuarios.mockResolvedValue([]);
  vi.stubGlobal("alert", vi.fn());
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: vi.fn() } });
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("MasterTenantUsersPage", () => {
  it("carga y muestra los usuarios del tenant", async () => {
    mockListTenantUsuarios.mockResolvedValue([makeUser()]);
    renderPage();
    await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
    expect(mockListTenantUsuarios).toHaveBeenCalledWith("tenant-1");
  });

  it("muestra mensaje cuando no hay usuarios", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Sin usuarios en este tenant.")).toBeInTheDocument());
  });

  it("muestra el error si falla la carga", async () => {
    mockListTenantUsuarios.mockRejectedValue(new Error("fail"));
    renderPage();
    await waitFor(() => expect(screen.getByText(/No se pudo cargar usuarios/)).toBeInTheDocument());
  });

  it("el boton Actualizar vuelve a pedir la lista", async () => {
    mockListTenantUsuarios.mockResolvedValue([makeUser()]);
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /actualizar/i }));
    await waitFor(() => expect(mockListTenantUsuarios).toHaveBeenCalledTimes(2));
  });

  it("el boton Tenants navega de vuelta al listado", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Sin usuarios en este tenant.")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^tenants$/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/master/settings/tenants");
  });

  describe("acciones por estado", () => {
    it("Reset PW llama al servicio y muestra el token en el modal", async () => {
      mockListTenantUsuarios.mockResolvedValue([makeUser({ estado: "activo" })]);
      mockResetTenantUsuarioPassword.mockResolvedValue({ message: "ok", resetToken: "RESET-123" });
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /reset pw/i }));
      expect(mockResetTenantUsuarioPassword).toHaveBeenCalledWith("tenant-1", 1);
      await waitFor(() => expect(screen.getByText("RESET-123")).toBeInTheDocument());
    });

    it("Reset 2FA llama al servicio", async () => {
      mockListTenantUsuarios.mockResolvedValue([makeUser({ estado: "activo" })]);
      mockResetTenantUsuario2FA.mockResolvedValue({ message: "ok", bypassToken: "BYPASS-9" });
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /reset 2fa/i }));
      expect(mockResetTenantUsuario2FA).toHaveBeenCalledWith("tenant-1", 1);
      await waitFor(() => expect(screen.getByText("BYPASS-9")).toBeInTheDocument());
    });

    it("Desbloquear solo aparece para usuarios bloqueados", async () => {
      mockListTenantUsuarios.mockResolvedValue([makeUser({ estado: "bloqueado" })]);
      mockDesbloquearTenantUsuario.mockResolvedValue({ message: "Usuario desbloqueado" });
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
      expect(screen.queryByRole("button", { name: /reset contraseña/i })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /desbloquear/i }));
      expect(mockDesbloquearTenantUsuario).toHaveBeenCalledWith("tenant-1", 1);
    });

    it("Regenerar invitación aparece para preregistrados", async () => {
      mockListTenantUsuarios.mockResolvedValue([makeUser({ estado: "preregistrado" })]);
      mockRegenerarInvitacionTenantUsuario.mockResolvedValue({ message: "ok", invitationToken: "INV-1" });
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /regenerar inv/i }));
      expect(mockRegenerarInvitacionTenantUsuario).toHaveBeenCalledWith("tenant-1", 1);
      await waitFor(() => expect(screen.getByText("INV-1")).toBeInTheDocument());
    });
  });

  describe("edición inline", () => {
    it("edita y guarda los campos de un usuario", async () => {
      mockListTenantUsuarios.mockResolvedValue([makeUser()]);
      mockUpdateTenantUser.mockResolvedValue(makeUser({ nombre: "Juanito" }));
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^editar$/i }));
      const nombreInput = screen.getByLabelText("Nombre");
      await user.clear(nombreInput);
      await user.type(nombreInput, "Juanito");
      await user.click(screen.getByRole("button", { name: /guardar/i }));
      await waitFor(() =>
        expect(mockUpdateTenantUser).toHaveBeenCalledWith(
          "tenant-1",
          1,
          expect.objectContaining({ nombre: "Juanito" }),
        ),
      );
    });

    it("cancelar edición descarta los cambios sin llamar a la API", async () => {
      mockListTenantUsuarios.mockResolvedValue([makeUser()]);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("juan.perez")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^editar$/i }));
      await user.click(screen.getByRole("button", { name: /cancelar/i }));
      expect(mockUpdateTenantUser).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: /^editar$/i })).toBeInTheDocument();
    });
  });

  describe("preregistrar usuario", () => {
    it("abre el modal, preregistra y muestra el token de invitación", async () => {
      mockPreregistrarTenantUsuario.mockResolvedValue({ message: "ok", invitationToken: "NEW-TOKEN" });
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Sin usuarios en este tenant.")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /preregistrar usuario/i }));
      await user.type(screen.getByLabelText("Username"), "nuevo.usuario");
      await user.click(screen.getByRole("button", { name: /^preregistrar$/i }));
      await waitFor(() => expect(mockPreregistrarTenantUsuario).toHaveBeenCalledWith("tenant-1", "nuevo.usuario", 4));
      await waitFor(() => expect(screen.getByText("NEW-TOKEN")).toBeInTheDocument());
    });

    it("cancelar cierra el modal sin llamar a la API", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Sin usuarios en este tenant.")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /preregistrar usuario/i }));
      await user.click(screen.getByRole("button", { name: /cancelar/i }));
      expect(mockPreregistrarTenantUsuario).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
    });
  });
});
