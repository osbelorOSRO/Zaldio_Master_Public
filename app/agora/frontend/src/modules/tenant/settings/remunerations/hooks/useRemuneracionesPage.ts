import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notificarError, mensajeError } from "@/utils/notificaciones";
import { generarLiquidacionMensual, obtenerLiquidacionesMensuales, obtenerPaquetesComision } from "../services/commissionPackageService";
import { obtenerPerfilesLaborales } from "../services/employeeProfileService";
import { useCommissionPackages } from "./useCommissionPackages";
import { usePayrollRuns } from "./usePayrollRuns";
import { useVacationRecords } from "./useVacationRecords";
import { remunerationsKeys } from "./remunerationsKeys";

/**
 * Composition root de la página de Remuneraciones: paquetes de comisión
 * (useCommissionPackages), liquidaciones mensuales (usePayrollRuns) y
 * vacaciones (useVacationRecords) — cada uno con su propia query de React
 * Query, se cargan en paralelo sin coordinacion manual. `year`/`month` son
 * filtros compartidos por los 3 dominios, por eso viven acá. `generatePayroll`
 * cruza paquetes + liquidaciones (regenera ambos) y siembra directamente el
 * cache de las dos queries via `qc.setQueryData`, por eso tampoco pudo quedar
 * en un solo sub-hook.
 */
export function useRemuneracionesPage() {
  const qc = useQueryClient();
  const now = new Date();
  const [year, setYear] = useState(() => now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const { data: profiles = [], isLoading: loading } = useQuery({
    queryKey: remunerationsKeys.profiles(),
    queryFn: obtenerPerfilesLaborales,
  });

  const packages = useCommissionPackages(month);
  const payroll = usePayrollRuns();
  const vacationRecords = useVacationRecords(year, month);

  const generatePayroll = async () => {
    payroll.setPayrollRunLoading(true);

    try {
      await generarLiquidacionMensual(year, month);
      const [runs, pkgs] = await Promise.all([obtenerLiquidacionesMensuales(), obtenerPaquetesComision()]);
      qc.setQueryData(remunerationsKeys.payrollRuns(), runs);
      qc.setQueryData(remunerationsKeys.packages(), pkgs);
      payroll.setSelectedPayrollRunId(runs.find((r) => r.year === year && r.month === month)?.id ?? null);
    } catch (e) { notificarError(mensajeError(e, "No se pudo generar la liquidación.")); }
    finally { payroll.setPayrollRunLoading(false); }
  };

  return {
    profiles,
    commissionPackages: packages.commissionPackages,
    payrollRuns: payroll.payrollRuns,
    vacations: vacationRecords.vacations,
    weeklyRestPreview: packages.weeklyRestPreview,
    loading,
    year,
    setYear,
    month,
    setMonth,
    packageLoading: packages.packageLoading,
    weeklyRestLoadingId: packages.weeklyRestLoadingId,
    qualityBonusSavingKey: packages.qualityBonusSavingKey,
    qualityBonusDrafts: packages.qualityBonusDrafts,
    setQualityBonusDrafts: packages.setQualityBonusDrafts,
    payrollRunLoading: payroll.payrollRunLoading,
    componentSavingId: payroll.componentSavingId,
    vacationSaving: vacationRecords.vacationSaving,
    selectedPayrollRunId: payroll.selectedPayrollRunId,
    setSelectedPayrollRunId: payroll.setSelectedPayrollRunId,
    selectedPayrollRun: payroll.selectedPayrollRun,
    vacationForm: vacationRecords.vacationForm,
    setVacationForm: vacationRecords.setVacationForm,
    generatePackage: packages.generatePackage,
    approvePackage: packages.approvePackage,
    annulPackage: packages.annulPackage,
    loadWeeklyRest: packages.loadWeeklyRest,
    updatePackageQualityBonus: packages.updatePackageQualityBonus,
    generatePayroll,
    applyVacationBonus: payroll.applyVacationBonus,
    applyLegalDeductions: payroll.applyLegalDeductions,
    updateComponent: payroll.updateComponent,
    approveRun: payroll.approveRun,
    annulRun: payroll.annulRun,
    createVacation: vacationRecords.createVacation,
    annulVacation: vacationRecords.annulVacation,
  };
}
