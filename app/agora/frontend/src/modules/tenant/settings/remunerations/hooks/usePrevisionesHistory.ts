import { useCallback, useReducer, useState } from "react";
import {
  agregarHistorialPrevisiones,
  eliminarHistorialPrevisiones,
  obtenerHistorialPrevisiones,
} from "../services/employeeProfileService";
import type { CreatePrevisionesHistoryEntryDto, EmployeePrevisionesHistory } from "../types/employeeProfile";
import { today } from "../EmpleadosPage/shared";
import { safeLoad } from "./safeLoad";

// Mismo razonamiento que el formulario de remuneración: open/form/saving
// son una transición única; historial/carga/error del listado son datos
// de fetch independientes.

interface PrevisionesFormState {
  open: boolean;
  form: CreatePrevisionesHistoryEntryDto;
  saving: boolean;
}

type PrevisionesFormAction =
  | { type: "opened"; form: CreatePrevisionesHistoryEntryDto }
  | { type: "closed" }
  | { type: "fieldChanged"; patch: Partial<CreatePrevisionesHistoryEntryDto> }
  | { type: "saveStarted" }
  | { type: "saveSucceeded" }
  | { type: "saveFailed" };

const defaultPrevisionesForm = (): CreatePrevisionesHistoryEntryDto => ({ effective_from: today() });

const initialPrevisionesFormState: PrevisionesFormState = { open: false, form: defaultPrevisionesForm(), saving: false };

function previsionesFormReducer(state: PrevisionesFormState, action: PrevisionesFormAction): PrevisionesFormState {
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

interface UsePrevisionesHistoryParams {
  userId: number | null;
  onProfileChanged: () => Promise<void>;
}

/** Historial de previsiones del colaborador en edición: listado + alta/baja de entradas. */
export function usePrevisionesHistory({ userId, onProfileChanged }: UsePrevisionesHistoryParams) {
  const [previsionesHistory, setPrevisionesHistory] = useState<EmployeePrevisionesHistory[]>([]);
  const [previsionesLoading, setPrevisionesLoading] = useState(false);
  const [previsionesError, setPrevisionesError] = useState<string | null>(null);
  const [previsionesFormState, dispatchPrevisionesForm] = useReducer(previsionesFormReducer, initialPrevisionesFormState);

  const load = useCallback(async (id: number) => {
    setPrevisionesLoading(true);
    setPrevisionesError(null);
    await safeLoad(() => obtenerHistorialPrevisiones(id), setPrevisionesHistory, setPrevisionesError, setPrevisionesLoading);
  }, []);

  const reset = useCallback(() => {
    dispatchPrevisionesForm({ type: "closed" });
  }, []);

  const clear = useCallback(() => setPrevisionesHistory([]), []);

  const togglePrevisionesForm = () => {
    if (previsionesFormState.open) {
      dispatchPrevisionesForm({ type: "closed" });
      return;
    }
    const last = previsionesHistory[0];
    dispatchPrevisionesForm({
      type: "opened",
      form: {
        effective_from: today(),
        health_provider: last?.health_provider ?? "",
        pension_provider: last?.pension_provider ?? "",
        compensation_fund: last?.compensation_fund ?? "",
        unemployment_insurance: last?.unemployment_insurance ?? "",
        mutual_provider: last?.mutual_provider ?? "",
      },
    });
  };

  const closePrevisionesForm = () => dispatchPrevisionesForm({ type: "closed" });

  const updatePrevisionesForm = (patch: Partial<CreatePrevisionesHistoryEntryDto>) =>
    dispatchPrevisionesForm({ type: "fieldChanged", patch });

  const addPrevisionesEntry = async () => {
    if (!userId) return;
    dispatchPrevisionesForm({ type: "saveStarted" });
    setPrevisionesError(null);
    try {
      await agregarHistorialPrevisiones(userId, previsionesFormState.form);
      setPrevisionesHistory(await obtenerHistorialPrevisiones(userId));
      await onProfileChanged();
      dispatchPrevisionesForm({ type: "saveSucceeded" });
    } catch (e) {
      setPrevisionesError(e instanceof Error ? e.message : "No se pudo guardar la entrada.");
      dispatchPrevisionesForm({ type: "saveFailed" });
    }
  };

  const deletePrevisionesEntry = async (id: number) => {
    if (!userId || !confirm("¿Eliminar esta entrada de previsiones?")) return;
    setPrevisionesError(null);
    try {
      await eliminarHistorialPrevisiones(id);
      setPrevisionesHistory(await obtenerHistorialPrevisiones(userId));
    } catch (e) {
      setPrevisionesError(e instanceof Error ? e.message : "No se pudo eliminar.");
    }
  };

  return {
    previsionesHistory,
    previsionesLoading,
    previsionesError,
    previsionesFormState,
    togglePrevisionesForm,
    closePrevisionesForm,
    updatePrevisionesForm,
    addPrevisionesEntry,
    deletePrevisionesEntry,
    load,
    reset,
    clear,
  };
}
