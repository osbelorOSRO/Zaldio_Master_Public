import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ProfilePage from "@/modules/profile/ProfilePage";
import type { MeProfile } from "@/services/profileService";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}><ProfilePage /></QueryClientProvider>,
  );
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => mockNavigate };
});

const mockGetMe = vi.fn();
const mockLogoutSession = vi.fn();
const mockRemovePhoto = vi.fn();
const mockUploadPhoto = vi.fn();
const mockUpdateMe = vi.fn();
const mockChangeMyPassword = vi.fn();
const mockInitMy2faReconfigure = vi.fn();
const mockConfirmMy2faReconfigure = vi.fn();
vi.mock("@/services/profileService", () => ({
  getMe: (...a: unknown[]) => mockGetMe(...a),
  logoutSession: (...a: unknown[]) => mockLogoutSession(...a),
  removePhoto: (...a: unknown[]) => mockRemovePhoto(...a),
  uploadPhoto: (...a: unknown[]) => mockUploadPhoto(...a),
  updateMe: (...a: unknown[]) => mockUpdateMe(...a),
  changeMyPassword: (...a: unknown[]) => mockChangeMyPassword(...a),
  initMy2faReconfigure: (...a: unknown[]) => mockInitMy2faReconfigure(...a),
  confirmMy2faReconfigure: (...a: unknown[]) => mockConfirmMy2faReconfigure(...a),
}));

const mockClear = vi.fn();
let mockSessionUser: { nombre: string; username: string; email: string; rol: string; features: Record<string, boolean> } | null = null;
vi.mock("@/context/SessionContext", () => ({
  useSession: () => ({ user: mockSessionUser, loading: false, refresh: vi.fn(), clear: mockClear }),
}));

const mockSetPhotoUrl = vi.fn();
let mockPhotoUrl: string | null = null;
vi.mock("@/context/ProfilePhotoContext", () => ({
  useProfilePhoto: () => ({ photoUrl: mockPhotoUrl, setPhotoUrl: mockSetPhotoUrl }),
}));

const mockSetTheme = vi.fn();
let mockTheme: "dark" | "light" = "dark";
vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ theme: mockTheme, setTheme: mockSetTheme }),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeProfile = (overrides: Partial<MeProfile> = {}): MeProfile => ({
  id: 1,
  username: "juan.perez",
  nombre: "Juan",
  apellido: "Pérez",
  email: "juan@test.cl",
  telefono: "+56912345678",
  rol: "admin",
  permisos: [],
  features: {
    conversations: true,
    reports: false,
    settings: true,
    botView: false,
    botControl: false,
    scheduleControl: false,
    salesManagement: false,
    socialPostings: false,
    controlEtapas: false,
    superadmin: false,
  },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockSessionUser = {
    nombre: "Juan",
    username: "juan.perez",
    email: "juan@test.cl",
    rol: "admin",
    features: { settings: true, conversations: true, reports: false },
  };
  mockPhotoUrl = null;
  mockTheme = "dark";
  mockGetMe.mockResolvedValue(makeProfile());
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("ProfilePage", () => {
  it("muestra 'Cargando...' antes de que resuelva getMe", () => {
    mockGetMe.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText("Cargando...")).toBeInTheDocument();
  });

  it("muestra nombre, email y rol del perfil cargado", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Juan Pérez")).toBeInTheDocument());
    expect(screen.getAllByText("juan@test.cl").length).toBeGreaterThan(0);
  });

  describe("navegación de tabs", () => {
    it("arranca en la tab Datos", async () => {
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
    });

    it("cambia a Permisos al hacer click", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /permisos/i }));
      expect(screen.getByText(/Accesos del rol/)).toBeInTheDocument();
    });

    it("cambia a Seguridad al hacer click", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /seguridad/i }));
      expect(screen.getByText("Opciones de seguridad")).toBeInTheDocument();
    });

    it("cambia a Tema al hacer click", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^tema$/i }));
      expect(screen.getByText("Tema de la interfaz")).toBeInTheDocument();
    });
  });

  describe("DatosTab", () => {
    it("permite editar y guardar el propio perfil", async () => {
      mockUpdateMe.mockResolvedValue(makeProfile());
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /editar/i }));
      const nombreInput = screen.getByLabelText("Nombre");
      await user.clear(nombreInput);
      await user.type(nombreInput, "Juanito");
      await user.click(screen.getByRole("button", { name: /guardar/i }));
      await waitFor(() => expect(mockUpdateMe).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Juanito" })));
    });

    it("mantiene autoedición aunque el usuario no tenga features de settings", async () => {
      mockSessionUser = { ...mockSessionUser!, features: { settings: false } };
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      expect(screen.getByRole("button", { name: /editar/i })).toBeInTheDocument();
    });
  });

  describe("PermisosTab", () => {
    it("muestra Activo para features en true y No para features en false", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /permisos/i }));
      const conversationsRow = screen.getByText("Contacts / Threads / Ads WA").closest("div");
      expect(conversationsRow).toHaveTextContent("Activo");
      const reportsRow = screen.getByText("Reportes CSV").closest("div");
      expect(reportsRow).toHaveTextContent("No");
    });
  });

  describe("SeguridadTab", () => {
    async function goToSeguridad() {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /seguridad/i }));
      return user;
    }

    it("muestra error si las contraseñas no coinciden, sin llamar a la API", async () => {
      const user = await goToSeguridad();
      await user.click(screen.getByText("Cambiar contraseña"));
      await user.type(screen.getByLabelText(/contraseña actual/i), "Actual123");
      await user.type(screen.getByLabelText("Nueva contraseña"), "password1");
      await user.type(screen.getByLabelText("Confirmar nueva contraseña"), "password2");
      await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));
      expect(screen.getByText("Las contraseñas no coinciden")).toBeInTheDocument();
      expect(mockChangeMyPassword).not.toHaveBeenCalled();
    });

    it("cambia la contraseña exitosamente", async () => {
      mockChangeMyPassword.mockResolvedValue({});
      const user = await goToSeguridad();
      await user.click(screen.getByText("Cambiar contraseña"));
      await user.type(screen.getByLabelText(/contraseña actual/i), "Actual123");
      await user.type(screen.getByLabelText("Nueva contraseña"), "password1");
      await user.type(screen.getByLabelText("Confirmar nueva contraseña"), "password1");
      await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));
      await waitFor(() => expect(screen.getByText("Contraseña actualizada correctamente")).toBeInTheDocument());
      expect(mockChangeMyPassword).toHaveBeenCalledWith("Actual123", "password1", "password1");
    });

    it("flujo 2FA: init muestra QR y confirmar muestra éxito", async () => {
      mockInitMy2faReconfigure.mockResolvedValue({ otpauth_url: "otpauth://totp/test" });
      mockConfirmMy2faReconfigure.mockResolvedValue({});
      const user = await goToSeguridad();
      await user.click(screen.getByText("Configurar autenticador"));
      await user.type(screen.getByLabelText("Contraseña actual"), "mypassword");
      await user.click(screen.getByRole("button", { name: /continuar/i }));
      await waitFor(() => expect(screen.getByText(/Escanea este código/)).toBeInTheDocument());
      expect(mockInitMy2faReconfigure).toHaveBeenCalledWith("mypassword");

      await user.click(screen.getByRole("button", { name: /ya escaneé el código/i }));
      await user.type(screen.getByLabelText("Código de 6 dígitos"), "123456");
      await user.click(screen.getByRole("button", { name: /^confirmar$/i }));
      await waitFor(() => expect(screen.getByText("Autenticador configurado correctamente")).toBeInTheDocument());
      expect(mockConfirmMy2faReconfigure).toHaveBeenCalledWith("123456");
    });
  });

  describe("AparienciaTab", () => {
    it("llama a setTheme al seleccionar Claro", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^tema$/i }));
      await user.click(screen.getByLabelText("Claro"));
      expect(mockSetTheme).toHaveBeenCalledWith("light");
    });
  });

  describe("Avatar", () => {
    it("quitar foto llama a removePhoto y limpia el contexto", async () => {
      mockPhotoUrl = "https://example.com/photo.jpg";
      mockRemovePhoto.mockResolvedValue(undefined);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /quitar foto/i }));
      await waitFor(() => expect(mockRemovePhoto).toHaveBeenCalledOnce());
      expect(mockSetPhotoUrl).toHaveBeenCalledWith(null);
    });
  });

  describe("Logout", () => {
    it("cierra sesión, limpia el contexto y navega a login", async () => {
      mockLogoutSession.mockResolvedValue(undefined);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Información personal")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /cerrar sesión/i }));
      await waitFor(() => expect(mockLogoutSession).toHaveBeenCalledOnce());
      expect(mockClear).toHaveBeenCalledOnce();
      expect(mockNavigate).toHaveBeenCalledWith("/login", { replace: true });
    });
  });
});
