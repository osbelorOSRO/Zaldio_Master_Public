import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRemuneracionesPage } from "@/modules/tenant/settings/remunerations/hooks/useRemuneracionesPage";
import type { CommissionPackage, PayrollRun, VacationPeriod } from "@/modules/tenant/settings/remunerations/types/commissionPackage";
import type { EmployeeProfile } from "@/modules/tenant/settings/remunerations/types/employeeProfile";

function createWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
  return Wrapper;
}

function renderRemuneraciones() {
  return renderHook(() => useRemuneracionesPage(), { wrapper: createWrapper() });
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockObtenerPaquetesComision = vi.fn();
const mockGenerarPaqueteComision = vi.fn();
const mockAprobarPaqueteComision = vi.fn();
const mockAnularPaqueteComision = vi.fn();
const mockActualizarBonoCalidadPaquete = vi.fn();
const mockObtenerPreviewSemanaCorrida = vi.fn();
const mockObtenerLiquidacionesMensuales = vi.fn();
const mockGenerarLiquidacionMensual = vi.fn();
const mockActualizarComponenteLiquidacion = vi.fn();
const mockAprobarLiquidacionMensual = vi.fn();
const mockAnularLiquidacionMensual = vi.fn();
const mockObtenerVacaciones = vi.fn();
const mockCrearVacaciones = vi.fn();
const mockAnularVacaciones = vi.fn();
const mockAplicarBonoVacaciones = vi.fn();
const mockAplicarDescuentosLegales = vi.fn();

vi.mock("@/modules/tenant/settings/remunerations/services/commissionPackageService", () => ({
  obtenerPaquetesComision: (...a: unknown[]) => mockObtenerPaquetesComision(...a),
  generarPaqueteComision: (...a: unknown[]) => mockGenerarPaqueteComision(...a),
  aprobarPaqueteComision: (...a: unknown[]) => mockAprobarPaqueteComision(...a),
  anularPaqueteComision: (...a: unknown[]) => mockAnularPaqueteComision(...a),
  actualizarBonoCalidadPaquete: (...a: unknown[]) => mockActualizarBonoCalidadPaquete(...a),
  obtenerPreviewSemanaCorrida: (...a: unknown[]) => mockObtenerPreviewSemanaCorrida(...a),
  obtenerLiquidacionesMensuales: (...a: unknown[]) => mockObtenerLiquidacionesMensuales(...a),
  generarLiquidacionMensual: (...a: unknown[]) => mockGenerarLiquidacionMensual(...a),
  actualizarComponenteLiquidacion: (...a: unknown[]) => mockActualizarComponenteLiquidacion(...a),
  aprobarLiquidacionMensual: (...a: unknown[]) => mockAprobarLiquidacionMensual(...a),
  anularLiquidacionMensual: (...a: unknown[]) => mockAnularLiquidacionMensual(...a),
  obtenerVacaciones: (...a: unknown[]) => mockObtenerVacaciones(...a),
  crearVacaciones: (...a: unknown[]) => mockCrearVacaciones(...a),
  anularVacaciones: (...a: unknown[]) => mockAnularVacaciones(...a),
  aplicarBonoVacaciones: (...a: unknown[]) => mockAplicarBonoVacaciones(...a),
  aplicarDescuentosLegales: (...a: unknown[]) => mockAplicarDescuentosLegales(...a),
}));

const mockObtenerPerfilesLaborales = vi.fn();
vi.mock("@/modules/tenant/settings/remunerations/services/employeeProfileService", () => ({
  obtenerPerfilesLaborales: (...a: unknown[]) => mockObtenerPerfilesLaborales(...a),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeProfile = (overrides: Partial<EmployeeProfile> = {}): EmployeeProfile => ({
  id: 1,
  user_id: 1,
  status: "ACTIVE",
  role_type: "SALES",
  supervisor_user_id: null,
  hire_date: "2024-01-01",
  contract_type: "INDEFINIDO",
  payment_modality: "MENSUAL",
  weekly_hours: 44,
  base_salary: 500000,
  fixed_gratification: 0,
  health_provider: null,
  pension_provider: null,
  compensation_fund: null,
  unemployment_insurance: null,
  mutual_provider: null,
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
  user: { id: 1, username: "juan.perez", nombre: "Juan", apellido: "Pérez", run: "11111111-1", email: "juan@test.cl", telefono: null, cancelado: false },
  ...overrides,
} as unknown as EmployeeProfile);

const makePackage = (overrides: Partial<CommissionPackage> = {}): CommissionPackage => ({
  id: 1,
  origin_year: 2026,
  origin_month: 6,
  payment_year: 2026,
  payment_month: 7,
  status: "CALCULATED",
  employee_count: 1,
  sales_count: 1,
  total_points: 10,
  commissionable_points: 10,
  point_bonus_total: 0,
  sales_commission_total: 0,
  quality_bonus_total: 0,
  commercial_variable_total: 0,
  calculated_at: "2026-07-01T00:00:00Z",
  approved_at: null,
  annulled_at: null,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
  ...overrides,
});

const makeRun = (overrides: Partial<PayrollRun> = {}): PayrollRun => ({
  id: 1,
  year: 2026,
  month: 7,
  status: "CALCULATED",
  employee_count: 1,
  package_count: 1,
  labor_days_count: 22,
  payable_non_working_days_count: 0,
  base_salary_total: 500000,
  fixed_gratification_total: 0,
  point_bonus_total: 0,
  sales_commission_total: 0,
  weekly_rest_total: 0,
  quality_bonus_total: 0,
  vacation_bonus_total: 0,
  taxable_gross_total: 500000,
  legal_discounts_total: 0,
  net_payable_total: 500000,
  package_ids: [1],
  calculated_at: "2026-07-01T00:00:00Z",
  approved_at: null,
  paid_at: null,
  annulled_at: null,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
  employee_results: [],
  ...overrides,
});

const makeVacation = (overrides: Partial<VacationPeriod> = {}): VacationPeriod => ({
  id: 1,
  employee_profile_id: 1,
  user_id: 1,
  start_date: "2026-07-10",
  end_date: "2026-07-20",
  status: "ACTIVE",
  notes: null,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockObtenerPerfilesLaborales.mockResolvedValue([]);
  mockObtenerPaquetesComision.mockResolvedValue([]);
  mockObtenerLiquidacionesMensuales.mockResolvedValue([]);
  mockObtenerVacaciones.mockResolvedValue([]);
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("useRemuneracionesPage", () => {
  it("carga perfiles, paquetes y liquidaciones al montar", async () => {
    mockObtenerPerfilesLaborales.mockResolvedValue([makeProfile()]);
    mockObtenerPaquetesComision.mockResolvedValue([makePackage()]);
    mockObtenerLiquidacionesMensuales.mockResolvedValue([makeRun()]);

    const { result } = renderRemuneraciones();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.commissionPackages).toHaveLength(1));
    await waitFor(() => expect(result.current.payrollRuns).toHaveLength(1));

    expect(result.current.profiles).toHaveLength(1);
  });

  it("carga las vacaciones del año/mes en vista y recarga si cambian", async () => {
    mockObtenerVacaciones.mockResolvedValue([makeVacation()]);
    const { result } = renderRemuneraciones();
    await waitFor(() => expect(result.current.vacations).toHaveLength(1));

    mockObtenerVacaciones.mockClear();
    mockObtenerVacaciones.mockResolvedValue([]);
    act(() => result.current.setMonth(result.current.month === 12 ? 1 : result.current.month + 1));
    await waitFor(() => expect(mockObtenerVacaciones).toHaveBeenCalled());
  });

  it("generatePayroll regenera liquidaciones y paquetes, y selecciona la liquidación del mes en vista", async () => {
    const { result } = renderRemuneraciones();
    await waitFor(() => expect(result.current.loading).toBe(false));

    const { year, month } = result.current;
    mockGenerarLiquidacionMensual.mockResolvedValue(makeRun({ year, month }));
    mockObtenerLiquidacionesMensuales.mockResolvedValue([makeRun({ id: 9, year, month })]);
    mockObtenerPaquetesComision.mockResolvedValue([makePackage({ id: 9 })]);

    await act(async () => { await result.current.generatePayroll(); });

    expect(mockGenerarLiquidacionMensual).toHaveBeenCalledWith(year, month);
    expect(result.current.payrollRuns).toEqual([makeRun({ id: 9, year, month })]);
    expect(result.current.commissionPackages).toEqual([makePackage({ id: 9 })]);
    expect(result.current.selectedPayrollRunId).toBe(9);
  });

  it("createVacation delega en useVacationRecords y refresca el listado", async () => {
    const { result } = renderRemuneraciones();
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setVacationForm({ user_id: "1", start_date: "2026-07-10", end_date: "2026-07-20", notes: "" }));
    mockObtenerVacaciones.mockResolvedValue([makeVacation()]);

    await act(async () => { await result.current.createVacation(); });

    expect(mockCrearVacaciones).toHaveBeenCalledWith({ user_id: 1, start_date: "2026-07-10", end_date: "2026-07-20", notes: undefined });
    expect(result.current.vacations).toHaveLength(1);
  });

  it("approvePackage delega en useCommissionPackages", async () => {
    mockObtenerPaquetesComision.mockResolvedValue([makePackage()]);
    const { result } = renderRemuneraciones();
    await waitFor(() => expect(result.current.commissionPackages).toHaveLength(1));

    mockAprobarPaqueteComision.mockResolvedValue(makePackage({ status: "APPROVED" }));
    mockObtenerPaquetesComision.mockResolvedValue([makePackage({ status: "APPROVED" })]);

    await act(async () => { await result.current.approvePackage(result.current.commissionPackages[0]); });

    expect(mockAprobarPaqueteComision).toHaveBeenCalledWith(1);
    expect(result.current.commissionPackages[0].status).toBe("APPROVED");
  });

  it("approveRun delega en usePayrollRuns", async () => {
    mockObtenerLiquidacionesMensuales.mockResolvedValue([makeRun()]);
    const { result } = renderRemuneraciones();
    await waitFor(() => expect(result.current.payrollRuns).toHaveLength(1));

    mockAprobarLiquidacionMensual.mockResolvedValue(makeRun({ id: 1, status: "APPROVED" }));
    mockObtenerLiquidacionesMensuales.mockResolvedValue([makeRun({ status: "APPROVED" })]);

    await act(async () => { await result.current.approveRun(result.current.payrollRuns[0]); });

    expect(mockAprobarLiquidacionMensual).toHaveBeenCalledWith(1);
    expect(result.current.payrollRuns[0].status).toBe("APPROVED");
  });
});
