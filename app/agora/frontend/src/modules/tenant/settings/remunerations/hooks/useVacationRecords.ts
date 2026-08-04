import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notificarError, mensajeError } from "@/utils/notificaciones";
import { anularVacaciones, crearVacaciones, obtenerVacaciones } from "../services/commissionPackageService";
import { remunerationsKeys } from "./remunerationsKeys";

/** Vacaciones del mes seleccionado: listado (recargado al cambiar year/month) + crear/anular. */
export function useVacationRecords(year: number, month: number) {
  const qc = useQueryClient();
  const [vacationSaving, setVacationSaving] = useState(false);
  const [vacationForm, setVacationForm] = useState({ user_id: "", start_date: "", end_date: "", notes: "" });

  const { data: vacations = [], error: loadError } = useQuery({
    queryKey: remunerationsKeys.vacations(year, month),
    queryFn: () => obtenerVacaciones(year, month),
  });

  useEffect(() => {
    if (loadError) notificarError(mensajeError(loadError, "No se pudo cargar remuneraciones."));
  }, [loadError]);

  const invalidateVacations = () => qc.invalidateQueries({ queryKey: remunerationsKeys.vacations(year, month) });

  const createVacation = async () => {
    if (!vacationForm.user_id || !vacationForm.start_date || !vacationForm.end_date) return;
    setVacationSaving(true);

    try {
      await crearVacaciones({ user_id: Number(vacationForm.user_id), start_date: vacationForm.start_date, end_date: vacationForm.end_date, notes: vacationForm.notes || undefined });
      setVacationForm({ user_id: "", start_date: "", end_date: "", notes: "" });
      await invalidateVacations();
    } catch (e) { notificarError(mensajeError(e, "No se pudo registrar vacaciones.")); }
    finally { setVacationSaving(false); }
  };

  const annulVacation = async (id: number) => {
    setVacationSaving(true);

    try { await anularVacaciones(id); await invalidateVacations(); }
    catch (e) { notificarError(mensajeError(e, "No se pudo anular las vacaciones.")); }
    finally { setVacationSaving(false); }
  };

  return {
    vacations,
    vacationSaving,
    vacationForm,
    setVacationForm,
    createVacation,
    annulVacation,
  };
}
