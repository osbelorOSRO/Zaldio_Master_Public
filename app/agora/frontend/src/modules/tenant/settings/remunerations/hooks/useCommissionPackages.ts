import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notificarError, mensajeError } from "@/utils/notificaciones";
import {
  actualizarBonoCalidadPaquete,
  anularPaqueteComision,
  aprobarPaqueteComision,
  generarPaqueteComision,
  obtenerPaquetesComision,
  obtenerPreviewSemanaCorrida,
} from "../services/commissionPackageService";
import type { CommissionPackage, WeeklyRestPreview } from "../types/commissionPackage";
import { remunerationsKeys } from "./remunerationsKeys";

/** Paquetes de comisión del mes: generar, aprobar, anular, bono de calidad y preview de semana corrida. */
export function useCommissionPackages(month: number) {
  const qc = useQueryClient();
  const [packageLoading, setPackageLoading] = useState<"prev" | "curr" | null>(null);
  const [weeklyRestPreview, setWeeklyRestPreview] = useState<WeeklyRestPreview | null>(null);
  const [weeklyRestLoadingId, setWeeklyRestLoadingId] = useState<number | null>(null);
  const [qualityBonusSavingKey, setQualityBonusSavingKey] = useState<string | null>(null);
  const [qualityBonusDrafts, setQualityBonusDrafts] = useState<Record<string, number>>({});

  const { data: commissionPackages = [] } = useQuery({
    queryKey: remunerationsKeys.packages(),
    queryFn: obtenerPaquetesComision,
  });

  const invalidatePackages = () => qc.invalidateQueries({ queryKey: remunerationsKeys.packages() });

  const generatePackage = async (originYear: number, originMonth: number, slot: "prev" | "curr") => {
    setPackageLoading(slot);

    try {
      await generarPaqueteComision(originYear, originMonth);
      await invalidatePackages();
    } catch (e) { notificarError(mensajeError(e, "No se pudo generar el paquete.")); }
    finally { setPackageLoading(null); }
  };

  const approvePackage = async (pkg: CommissionPackage) => {
    setPackageLoading(pkg.payment_month === month ? "prev" : "curr");

    try { await aprobarPaqueteComision(pkg.id); await invalidatePackages(); }
    catch (e) { notificarError(mensajeError(e, "No se pudo aprobar el paquete.")); }
    finally { setPackageLoading(null); }
  };

  const annulPackage = async (pkg: CommissionPackage) => {
    setPackageLoading(pkg.payment_month === month ? "prev" : "curr");

    try { await anularPaqueteComision(pkg.id); await invalidatePackages(); }
    catch (e) { notificarError(mensajeError(e, "No se pudo anular el paquete.")); }
    finally { setPackageLoading(null); }
  };

  const loadWeeklyRest = async (pkg: CommissionPackage) => {
    setWeeklyRestLoadingId(pkg.id);

    try { setWeeklyRestPreview(await obtenerPreviewSemanaCorrida(pkg.id)); }
    catch (e) { notificarError(mensajeError(e, "No se pudo calcular semana corrida.")); }
    finally { setWeeklyRestLoadingId(null); }
  };

  const updatePackageQualityBonus = async (
    packageId: number,
    employeeProfileId: number,
    amount: number,
  ) => {
    const savingKey = `${packageId}-${employeeProfileId}`;
    setQualityBonusSavingKey(savingKey);

    try {
      await actualizarBonoCalidadPaquete(packageId, employeeProfileId, amount);
      const [preview] = await Promise.all([
        obtenerPreviewSemanaCorrida(packageId),
        invalidatePackages(),
      ]);
      setWeeklyRestPreview(preview);
      setQualityBonusDrafts((current) => {
        const next = { ...current };
        delete next[savingKey];
        return next;
      });
    } catch (e) {
      notificarError(mensajeError(e, "No se pudo actualizar el bono de calidad."));
    } finally {
      setQualityBonusSavingKey(null);
    }
  };

  return {
    commissionPackages,
    packageLoading,
    weeklyRestPreview,
    weeklyRestLoadingId,
    qualityBonusSavingKey,
    qualityBonusDrafts,
    setQualityBonusDrafts,
    generatePackage,
    approvePackage,
    annulPackage,
    loadWeeklyRest,
    updatePackageQualityBonus,
  };
}
