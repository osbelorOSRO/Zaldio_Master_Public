import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notificarError, mensajeError } from "@/utils/notificaciones";
import {
  actualizarComponenteLiquidacion,
  anularLiquidacionMensual,
  aplicarDescuentosLegales,
  aplicarBonoVacaciones,
  aprobarLiquidacionMensual,
  obtenerLiquidacionesMensuales,
} from "../services/commissionPackageService";
import type { PayrollRun } from "../types/commissionPackage";
import { remunerationsKeys } from "./remunerationsKeys";

/** Liquidaciones mensuales: generar (via composition root, cruza con paquetes), aprobar/anular, componentes y bonos. */
export function usePayrollRuns() {
  const qc = useQueryClient();
  const [payrollRunLoading, setPayrollRunLoading] = useState(false);
  const [componentSavingId, setComponentSavingId] = useState<number | null>(null);
  const [selectedPayrollRunId, setSelectedPayrollRunId] = useState<number | null>(null);

  const { data: payrollRuns = [] } = useQuery({
    queryKey: remunerationsKeys.payrollRuns(),
    queryFn: obtenerLiquidacionesMensuales,
  });

  const selectedPayrollRun = payrollRuns.find((r) => r.id === selectedPayrollRunId) ?? null;

  const patchRun = (updated: PayrollRun, selectId?: number) => {
    qc.setQueryData(remunerationsKeys.payrollRuns(), (old: PayrollRun[] = []) =>
      old.map((r) => (r.id === updated.id ? updated : r)),
    );
    if (selectId !== undefined) setSelectedPayrollRunId(selectId);
  };

  const applyVacationBonus = async (run: PayrollRun, employeeResultId: number) => {
    setPayrollRunLoading(true);

    try { const updated = await aplicarBonoVacaciones(run.id, employeeResultId); patchRun(updated, updated.id); }
    catch (e) { notificarError(mensajeError(e, "No se pudo aplicar bono vacaciones.")); }
    finally { setPayrollRunLoading(false); }
  };

  const applyLegalDeductions = async (run: PayrollRun, employeeResultId: number) => {
    setPayrollRunLoading(true);

    try { const updated = await aplicarDescuentosLegales(run.id, employeeResultId); patchRun(updated, updated.id); }
    catch (e) { notificarError(mensajeError(e, "No se pudo aplicar descuentos legales.")); }
    finally { setPayrollRunLoading(false); }
  };

  const updateComponent = async (componentId: number, amount: number) => {
    setComponentSavingId(componentId);

    try { const updated = await actualizarComponenteLiquidacion(componentId, amount); patchRun(updated, updated.id); }
    catch (e) { notificarError(mensajeError(e, "No se pudo actualizar el componente.")); }
    finally { setComponentSavingId(null); }
  };

  const approveRun = async (run: PayrollRun) => {
    setPayrollRunLoading(true);

    try { const updated = await aprobarLiquidacionMensual(run.id); patchRun(updated, updated.id); }
    catch (e) { notificarError(mensajeError(e, "No se pudo aprobar la liquidación.")); }
    finally { setPayrollRunLoading(false); }
  };

  const annulRun = async (run: PayrollRun) => {
    setPayrollRunLoading(true);

    try { const updated = await anularLiquidacionMensual(run.id); patchRun(updated, updated.id); }
    catch (e) { notificarError(mensajeError(e, "No se pudo anular la liquidación.")); }
    finally { setPayrollRunLoading(false); }
  };

  return {
    payrollRuns,
    payrollRunLoading,
    setPayrollRunLoading,
    componentSavingId,
    selectedPayrollRunId,
    setSelectedPayrollRunId,
    selectedPayrollRun,
    applyVacationBonus,
    applyLegalDeductions,
    updateComponent,
    approveRun,
    annulRun,
  };
}
