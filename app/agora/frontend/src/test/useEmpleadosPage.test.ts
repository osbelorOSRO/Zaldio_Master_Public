import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEmpleadosPage } from "@/modules/tenant/settings/remunerations/hooks/useEmpleadosPage";
import type { Usuario } from "@/modules/tenant/settings/access/types/usuario";
import type { EmployeeProfile, EmployeeVacationLegalPeriod } from "@/modules/tenant/settings/remunerations/types/employeeProfile";

function createWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
  return Wrapper;
}

function renderEmpleadosPage() {
  return renderHook(() => useEmpleadosPage(), { wrapper: createWrapper() });
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockObtenerUsuarios = vi.fn();
vi.mock("@/modules/tenant/settings/access/services/usuarioService", () => ({
  obtenerUsuarios: (...args: unknown[]) => mockObtenerUsuarios(...args),
}));

const mockObtenerPerfilesLaborales = vi.fn();
const mockGuardarPerfilLaboral = vi.fn();
const mockEliminarPerfilLaboral = vi.fn();
const mockObtenerHistorialSalarial = vi.fn();
const mockAgregarHistorialSalarial = vi.fn();
const mockEliminarHistorialSalarial = vi.fn();
const mockObtenerHistorialPrevisiones = vi.fn();
const mockAgregarHistorialPrevisiones = vi.fn();
const mockEliminarHistorialPrevisiones = vi.fn();
const mockObtenerPeriodosVacaciones = vi.fn();
const mockCrearPeriodoVacaciones = vi.fn();
const mockEliminarPeriodoVacaciones = vi.fn();
const mockCrearSolicitudVacaciones = vi.fn();
const mockAnularSolicitudVacaciones = vi.fn();

vi.mock("@/modules/tenant/settings/remunerations/services/employeeProfileService", () => ({
  obtenerPerfilesLaborales: (...args: unknown[]) => mockObtenerPerfilesLaborales(...args),
  guardarPerfilLaboral: (...args: unknown[]) => mockGuardarPerfilLaboral(...args),
  eliminarPerfilLaboral: (...args: unknown[]) => mockEliminarPerfilLaboral(...args),
  obtenerHistorialSalarial: (...args: unknown[]) => mockObtenerHistorialSalarial(...args),
  agregarHistorialSalarial: (...args: unknown[]) => mockAgregarHistorialSalarial(...args),
  eliminarHistorialSalarial: (...args: unknown[]) => mockEliminarHistorialSalarial(...args),
  obtenerHistorialPrevisiones: (...args: unknown[]) => mockObtenerHistorialPrevisiones(...args),
  agregarHistorialPrevisiones: (...args: unknown[]) => mockAgregarHistorialPrevisiones(...args),
  eliminarHistorialPrevisiones: (...args: unknown[]) => mockEliminarHistorialPrevisiones(...args),
  obtenerPeriodosVacaciones: (...args: unknown[]) => mockObtenerPeriodosVacaciones(...args),
  crearPeriodoVacaciones: (...args: unknown[]) => mockCrearPeriodoVacaciones(...args),
  eliminarPeriodoVacaciones: (...args: unknown[]) => mockEliminarPeriodoVacaciones(...args),
  crearSolicitudVacaciones: (...args: unknown[]) => mockCrearSolicitudVacaciones(...args),
  anularSolicitudVacaciones: (...args: unknown[]) => mockAnularSolicitudVacaciones(...args),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeUsuario = (overrides: Partial<Usuario> = {}): Usuario => ({
  id: 1,
  username: "juan.perez",
  nombre: "Juan",
  apellido: "Pérez",
  run: "11111111-1",
  telefono: null,
  email: "juan@test.cl",
  creado_en: "2024-01-01T00:00:00Z",
  actualizado_en: "2024-01-01T00:00:00Z",
  creado_por_username: null,
  actualizado_por_username: null,
  rol: null,
  estado: "activo",
  ...overrides,
});

const makeProfile = (overrides: Partial<EmployeeProfile> = {}): EmployeeProfile => ({
  id: 10,
  user_id: 1,
  status: "ACTIVE",
  role_type: "SELLER",
  supervisor_user_id: null,
  hire_date: "2024-01-15",
  contract_type: "INDEFINITE",
  payment_modality: "FULL_TIME",
  weekly_hours: 44,
  base_salary: 500000,
  fixed_gratification: 20000,
  health_provider: "Fonasa",
  pension_provider: "AFP Capital",
  compensation_fund: null,
  unemployment_insurance: null,
  mutual_provider: null,
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
  user: {
    id: 1,
    username: "juan.perez",
    nombre: "Juan",
    apellido: "Pérez",
    run: "11111111-1",
    email: "juan@test.cl",
    telefono: null,
    cancelado: false,
  },
  supervisor: null,
  ...overrides,
});

const makeVacationPeriod = (overrides: Partial<EmployeeVacationLegalPeriod> = {}): EmployeeVacationLegalPeriod => ({
  id: 100,
  employee_profile_id: 10,
  period_start: "2024-01-15",
  period_end: "2025-01-15",
  total_days: 15,
  notes: null,
  created_at: "2024-01-15T00:00:00Z",
  days_used: 0,
  days_available: 15,
  requests: [],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockObtenerUsuarios.mockResolvedValue([]);
  mockObtenerPerfilesLaborales.mockResolvedValue([]);
  mockObtenerHistorialSalarial.mockResolvedValue([]);
  mockObtenerHistorialPrevisiones.mockResolvedValue([]);
  mockObtenerPeriodosVacaciones.mockResolvedValue([]);
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("useEmpleadosPage", () => {
  describe("carga inicial", () => {
    it("arranca en loading y termina en false", async () => {
      const { result } = renderEmpleadosPage();
      expect(result.current.loading).toBe(true);
      await waitFor(() => expect(result.current.loading).toBe(false));
    });

    it("carga usuarios y perfiles laborales en paralelo", async () => {
      mockObtenerUsuarios.mockResolvedValue([makeUsuario()]);
      mockObtenerPerfilesLaborales.mockResolvedValue([makeProfile()]);
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.profiles).toHaveLength(1));
      expect(mockObtenerUsuarios).toHaveBeenCalledOnce();
      expect(mockObtenerPerfilesLaborales).toHaveBeenCalledOnce();
    });

    it("availableUsers excluye usuarios que ya tienen perfil laboral", async () => {
      mockObtenerUsuarios.mockResolvedValue([
        makeUsuario({ id: 1 }),
        makeUsuario({ id: 2, username: "ana" }),
      ]);
      mockObtenerPerfilesLaborales.mockResolvedValue([makeProfile({ user_id: 1 })]);
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.availableUsers.map((u) => u.id)).toEqual([2]);
    });

    it("error queda seteado si falla la carga", async () => {
      mockObtenerUsuarios.mockRejectedValue(new Error("network"));
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.error).toBe("network"));
    });
  });

  describe("busqueda", () => {
    it("filteredProfiles filtra por nombre/username/run", async () => {
      mockObtenerPerfilesLaborales.mockResolvedValue([
        makeProfile({ id: 1, user_id: 1, user: { ...makeProfile().user, username: "juan", nombre: "Juan", apellido: "Pérez" } }),
        makeProfile({ id: 2, user_id: 2, user: { ...makeProfile().user, id: 2, username: "ana", nombre: "Ana", apellido: "López" } }),
      ]);
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.filteredProfiles).toHaveLength(2));
      act(() => result.current.setSearch("ana"));
      expect(result.current.filteredProfiles).toHaveLength(1);
      expect(result.current.filteredProfiles[0].user.username).toBe("ana");
    });
  });

  describe("startCreate", () => {
    it("no hace nada si no hay selectedUserId", async () => {
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startCreate());
      expect(result.current.editingProfile).toBeNull();
    });

    it("crea un perfil fake con isNewProfile=true", async () => {
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.setSelectedUserId(7));
      act(() => result.current.startCreate());
      expect(result.current.editingProfile?.user_id).toBe(7);
      expect(result.current.isNewProfile).toBe(true);
    });

    it("no dispara carga de historiales (perfil nuevo sin datos)", async () => {
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.setSelectedUserId(7));
      act(() => result.current.startCreate());
      expect(mockObtenerHistorialSalarial).not.toHaveBeenCalled();
    });
  });

  describe("startEdit", () => {
    it("carga salario, previsiones y vacaciones del colaborador", async () => {
      const profile = makeProfile();
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      expect(result.current.isNewProfile).toBe(false);
      await waitFor(() => expect(mockObtenerHistorialSalarial).toHaveBeenCalledWith(profile.user_id));
      expect(mockObtenerHistorialPrevisiones).toHaveBeenCalledWith(profile.user_id);
      expect(mockObtenerPeriodosVacaciones).toHaveBeenCalledWith(profile.user_id);
    });
  });

  describe("cancelEdit", () => {
    it("limpia editingProfile y selectedUserId", async () => {
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.setSelectedUserId(7));
      act(() => result.current.startCreate());
      act(() => result.current.cancelEdit());
      expect(result.current.editingProfile).toBeNull();
      expect(result.current.selectedUserId).toBe("");
    });
  });

  describe("saveContract", () => {
    it("guarda el contrato y recarga la lista de perfiles", async () => {
      mockGuardarPerfilLaboral.mockResolvedValue(makeProfile());
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.setSelectedUserId(1));
      act(() => result.current.startCreate());
      await act(async () => { await result.current.saveContract(); });
      expect(mockGuardarPerfilLaboral).toHaveBeenCalledWith(1, result.current.contractForm);
      expect(mockObtenerPerfilesLaborales).toHaveBeenCalledTimes(2); // carga inicial + tras guardar
    });
  });

  describe("deleteProfile", () => {
    it("respeta confirm() = false", async () => {
      vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
      const profile = makeProfile();
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      await act(async () => { await result.current.deleteProfile(profile); });
      expect(mockEliminarPerfilLaboral).not.toHaveBeenCalled();
    });

    it("elimina y cierra la edición si se estaba editando ese perfil", async () => {
      const profile = makeProfile();
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      await act(async () => { await result.current.deleteProfile(profile); });
      expect(mockEliminarPerfilLaboral).toHaveBeenCalledWith(profile.user_id);
      expect(result.current.editingProfile).toBeNull();
    });
  });

  describe("historial salarial", () => {
    it("addSalaryEntry guarda, refresca el historial y recarga perfiles", async () => {
      const profile = makeProfile();
      mockAgregarHistorialSalarial.mockResolvedValue({});
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      await waitFor(() => expect(mockObtenerHistorialSalarial).toHaveBeenCalled());
      mockObtenerHistorialSalarial.mockClear();
      await act(async () => { await result.current.addSalaryEntry(); });
      expect(mockAgregarHistorialSalarial).toHaveBeenCalledWith(profile.user_id, result.current.salaryFormState.form);
      expect(mockObtenerHistorialSalarial).toHaveBeenCalledWith(profile.user_id);
    });

    it("deleteSalaryEntry no llama a la API si confirm() = false", async () => {
      vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
      const profile = makeProfile();
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      await act(async () => { await result.current.deleteSalaryEntry(1); });
      expect(mockEliminarHistorialSalarial).not.toHaveBeenCalled();
    });
  });

  describe("historial de previsiones", () => {
    it("addPrevisionesEntry guarda y refresca el historial", async () => {
      const profile = makeProfile();
      mockAgregarHistorialPrevisiones.mockResolvedValue({});
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      await waitFor(() => expect(mockObtenerHistorialPrevisiones).toHaveBeenCalled());
      mockObtenerHistorialPrevisiones.mockClear();
      await act(async () => { await result.current.addPrevisionesEntry(); });
      expect(mockAgregarHistorialPrevisiones).toHaveBeenCalledWith(profile.user_id, result.current.previsionesFormState.form);
      expect(mockObtenerHistorialPrevisiones).toHaveBeenCalledWith(profile.user_id);
    });
  });

  describe("vacaciones", () => {
    it("togglePeriodForm usa el hire_date del contrato como period_start por defecto", async () => {
      const profile = makeProfile({ hire_date: "2023-05-01" });
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      act(() => result.current.togglePeriodForm());
      expect(result.current.periodFormState.form.period_start).toBe("2023-05-01");
    });

    it("addVacationPeriod agrega el período creado a la lista", async () => {
      const profile = makeProfile();
      const created = makeVacationPeriod();
      mockCrearPeriodoVacaciones.mockResolvedValue(created);
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      act(() => result.current.togglePeriodForm());
      await act(async () => { await result.current.addVacationPeriod(); });
      expect(result.current.vacationPeriods).toContainEqual(created);
    });

    it("deleteVacationPeriod quita el período de la lista", async () => {
      const profile = makeProfile();
      const period = makeVacationPeriod();
      mockObtenerPeriodosVacaciones.mockResolvedValue([period]);
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      await waitFor(() => expect(result.current.vacationPeriods).toHaveLength(1));
      await act(async () => { await result.current.deleteVacationPeriod(period.id); });
      expect(result.current.vacationPeriods).toHaveLength(0);
    });

    it("addVacationRequest reemplaza el período actualizado en la lista", async () => {
      const profile = makeProfile();
      const period = makeVacationPeriod();
      const updated = { ...period, days_used: 5, days_available: 10 };
      mockObtenerPeriodosVacaciones.mockResolvedValue([period]);
      mockCrearSolicitudVacaciones.mockResolvedValue(updated);
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      await waitFor(() => expect(result.current.vacationPeriods).toHaveLength(1));
      act(() => result.current.toggleRequestForm(period.id));
      await act(async () => { await result.current.addVacationRequest(); });
      expect(result.current.vacationPeriods[0].days_used).toBe(5);
    });

    it("annulVacationRequest no llama a la API si confirm() = false", async () => {
      vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
      const profile = makeProfile();
      const { result } = renderEmpleadosPage();
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.startEdit(profile));
      await act(async () => { await result.current.annulVacationRequest(1); });
      expect(mockAnularSolicitudVacaciones).not.toHaveBeenCalled();
    });
  });
});
