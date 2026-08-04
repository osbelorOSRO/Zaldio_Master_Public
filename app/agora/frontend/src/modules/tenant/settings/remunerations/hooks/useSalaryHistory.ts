import { useCallback, useReducer, useState } from "react";
import {
  agregarHistorialSalarial,
  eliminarHistorialSalarial,
  obtenerHistorialSalarial,
} from "../services/employeeProfileService";
import type { CreateSalaryHistoryEntryDto, EmployeeSalaryHistory } from "../types/employeeProfile";
import { today } from "../EmpleadosPage/shared";
import { safeLoad } from "./safeLoad";

// open/form/saving son la transición "abrir → editar → guardar → cerrar" de
// una sola entrada; salaryHistory/salaryLoading/salaryError quedan fuera
// porque describen datos de lista cargados de forma asíncrona y un banner de
// error compartido con la eliminación, no la transición del formulario.

interface SalaryFormState {
  open: boolean;
  form: CreateSalaryHistoryEntryDto;
  saving: boolean;
}

type SalaryFormAction =
  | { type: "opened"; form: CreateSalaryHistoryEntryDto }
  | { type: "closed" }
  | { type: "fieldChanged"; patch: Partial<CreateSalaryHistoryEntryDto> }
  | { type: "saveStarted" }
  | { type: "saveSucceeded" }
  | { type: "saveFailed" };

const defaultSalaryForm = (): CreateSalaryHistoryEntryDto => ({
  effective_from: today(),
  base_salary: 270000,
  fixed_gratification: 12000,
  notes: "",
});

const initialSalaryFormState: SalaryFormState = { open: false, form: defaultSalaryForm(), saving: false };

function salaryFormReducer(state: SalaryFormState, action: SalaryFormAction): SalaryFormState {
  switch (action.type) {
    case "opened":
      return { open: true, form: action.form, saving: false };
    case "closed":
      return { ...state, open: false };
    case "fieldChanged":
      return { ...state, form: { ...state.form, ...action.patch } };
    case "saveStarted":
      return { ...state, saving: true };
    case "saveSucceeded":
      return { ...state, saving: false, open: false };
    case "saveFailed":
      return { ...state, saving: false };
    default:
      return state;
  }
}

interface UseSalaryHistoryParams {
  userId: number | null;
  onProfileChanged: () => Promise<void>;
}

/** Historial de remuneración del colaborador en edición: listado + alta/baja de entradas. */
export function useSalaryHistory({ userId, onProfileChanged }: UseSalaryHistoryParams) {
  const [salaryHistory, setSalaryHistory] = useState<EmployeeSalaryHistory[]>([]);
  const [salaryLoading, setSalaryLoading] = useState(false);
  const [salaryError, setSalaryError] = useState<string | null>(null);
  const [salaryFormState, dispatchSalaryForm] = useReducer(salaryFormReducer, initialSalaryFormState);

  const load = useCallback(async (id: number) => {
    setSalaryLoading(true);
    setSalaryError(null);
    await safeLoad(() => obtenerHistorialSalarial(id), setSalaryHistory, setSalaryError, setSalaryLoading);
  }, []);

  const reset = useCallback(() => {
    dispatchSalaryForm({ type: "closed" });
  }, []);

  const clear = useCallback(() => setSalaryHistory([]), []);

  const toggleSalaryForm = () => {
    if (salaryFormState.open) {
      dispatchSalaryForm({ type: "closed" });
      return;
    }
    dispatchSalaryForm({
      type: "opened",
      form: {
        effective_from: today(),
        base_salary: salaryHistory[0]?.base_salary ?? 270000,
        fixed_gratification: salaryHistory[0]?.fixed_gratification ?? 12000,
        notes: "",
      },
    });
  };

  const closeSalaryForm = () => dispatchSalaryForm({ type: "closed" });

  const updateSalaryForm = (patch: Partial<CreateSalaryHistoryEntryDto>) =>
    dispatchSalaryForm({ type: "fieldChanged", patch });

  const addSalaryEntry = async () => {
    if (!userId) return;
    dispatchSalaryForm({ type: "saveStarted" });
    setSalaryError(null);
    try {
      await agregarHistorialSalarial(userId, salaryFormState.form);
      setSalaryHistory(await obtenerHistorialSalarial(userId));
      await onProfileChanged();
      dispatchSalaryForm({ type: "saveSucceeded" });
    } catch (e) {
      setSalaryError(e instanceof Error ? e.message : "No se pudo guardar la entrada.");
      dispatchSalaryForm({ type: "saveFailed" });
    }
  };

  const deleteSalaryEntry = async (id: number) => {
    if (!userId || !confirm("¿Eliminar esta entrada del historial salarial?")) return;
    setSalaryError(null);
    try {
      await eliminarHistorialSalarial(id);
      setSalaryHistory(await obtenerHistorialSalarial(userId));
    } catch (e) {
      setSalaryError(e instanceof Error ? e.message : "No se pudo eliminar.");
    }
  };

  return {
    salaryHistory,
    salaryLoading,
    salaryError,
    salaryFormState,
    toggleSalaryForm,
    closeSalaryForm,
    updateSalaryForm,
    addSalaryEntry,
    deleteSalaryEntry,
    load,
    reset,
    clear,
  };
}
