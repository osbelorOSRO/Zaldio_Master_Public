import { useCallback, useReducer, useState } from "react";
import {
  anularSolicitudVacaciones,
  crearPeriodoVacaciones,
  crearSolicitudVacaciones,
  eliminarPeriodoVacaciones,
  obtenerPeriodosVacaciones,
} from "../services/employeeProfileService";
import type {
  CreateVacationLegalPeriodDto,
  CreateVacationRequestDto,
  EmployeeVacationLegalPeriod,
} from "../types/employeeProfile";
import { safeLoad } from "./safeLoad";

// ── Nuevo período legal de vacaciones ────────────────────────────────────

interface PeriodFormState {
  open: boolean;
  form: CreateVacationLegalPeriodDto;
  saving: boolean;
}

type PeriodFormAction =
  | { type: "opened"; form: CreateVacationLegalPeriodDto }
  | { type: "closed" }
  | { type: "fieldChanged"; patch: Partial<CreateVacationLegalPeriodDto> }
  | { type: "saveStarted" }
  | { type: "saveSucceeded" }
  | { type: "saveFailed" };

const defaultPeriodForm = (): CreateVacationLegalPeriodDto => ({ period_start: "", period_end: "", total_days: 15 });

const initialPeriodFormState: PeriodFormState = { open: false, form: defaultPeriodForm(), saving: false };

function periodFormReducer(state: PeriodFormState, action: PeriodFormAction): PeriodFormState {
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
      return { open: false, form: defaultPeriodForm(), saving: false };
    case "saveFailed":
      return { ...state, saving: false };
    default:
      return state;
  }
}

// ── Nueva solicitud de disfrute de vacaciones ────────────────────────────
// openForPeriodId identifica cuál período tiene el formulario abierto (o
// ninguno). vacationError queda fuera de ambos reductores de vacaciones
// porque es un banner compartido por 4 operaciones distintas (crear
// período, eliminar período, crear solicitud, anular solicitud), no parte
// de una transición única.

interface RequestFormState {
  openForPeriodId: number | null;
  form: CreateVacationRequestDto;
  saving: boolean;
}

type RequestFormAction =
  | { type: "opened"; periodId: number; form: CreateVacationRequestDto }
  | { type: "closed" }
  | { type: "fieldChanged"; patch: Partial<CreateVacationRequestDto> }
  | { type: "saveStarted" }
  | { type: "saveSucceeded" }
  | { type: "saveFailed" };

const initialRequestFormState: RequestFormState = {
  openForPeriodId: null,
  form: { legal_period_id: 0, start_date: "", end_date: "" },
  saving: false,
};

function requestFormReducer(state: RequestFormState, action: RequestFormAction): RequestFormState {
  switch (action.type) {
    case "opened":
      return { openForPeriodId: action.periodId, form: action.form, saving: false };
    case "closed":
      return { ...state, openForPeriodId: null };
    case "fieldChanged":
      return { ...state, form: { ...state.form, ...action.patch } };
    case "saveStarted":
      return { ...state, saving: true };
    case "saveSucceeded":
      return { openForPeriodId: null, form: { legal_period_id: 0, start_date: "", end_date: "" }, saving: false };
    case "saveFailed":
      return { ...state, saving: false };
    default:
      return state;
  }
}

interface UseVacationManagementParams {
  userId: number | null;
  hireDate: string | null | undefined;
}

/** Períodos legales de vacaciones del colaborador en edición + sus solicitudes de disfrute. */
export function useVacationManagement({ userId, hireDate }: UseVacationManagementParams) {
  const [vacationPeriods, setVacationPeriods] = useState<EmployeeVacationLegalPeriod[]>([]);
  const [vacationLoading, setVacationLoading] = useState(false);
  const [vacationError, setVacationError] = useState<string | null>(null);
  const [periodFormState, dispatchPeriodForm] = useReducer(periodFormReducer, initialPeriodFormState);
  const [requestFormState, dispatchRequestForm] = useReducer(requestFormReducer, initialRequestFormState);

  const load = useCallback(async (id: number) => {
    setVacationLoading(true);
    setVacationError(null);
    await safeLoad(() => obtenerPeriodosVacaciones(id), setVacationPeriods, setVacationError, setVacationLoading);
  }, []);

  const reset = useCallback(() => {
    dispatchPeriodForm({ type: "closed" });
    dispatchRequestForm({ type: "closed" });
  }, []);

  const clear = useCallback(() => setVacationPeriods([]), []);

  const togglePeriodForm = () => {
    if (periodFormState.open) {
      dispatchPeriodForm({ type: "closed" });
      return;
    }
    dispatchPeriodForm({
      type: "opened",
      form: { period_start: hireDate ?? "", period_end: "", total_days: 15 },
    });
  };

  const closePeriodForm = () => dispatchPeriodForm({ type: "closed" });

  const updatePeriodForm = (patch: Partial<CreateVacationLegalPeriodDto>) =>
    dispatchPeriodForm({ type: "fieldChanged", patch });

  const addVacationPeriod = async () => {
    if (!userId) return;
    dispatchPeriodForm({ type: "saveStarted" });
    setVacationError(null);
    try {
      const created = await crearPeriodoVacaciones(userId, periodFormState.form);
      setVacationPeriods((prev) => [created, ...prev]);
      dispatchPeriodForm({ type: "saveSucceeded" });
    } catch (e) {
      setVacationError(e instanceof Error ? e.message : "No se pudo crear el período.");
      dispatchPeriodForm({ type: "saveFailed" });
    }
  };

  const deleteVacationPeriod = async (id: number) => {
    if (!confirm("¿Eliminar este período legal de vacaciones?")) return;
    setVacationError(null);
    try {
      await eliminarPeriodoVacaciones(id);
      setVacationPeriods((prev) => prev.filter((p) => p.id !== id));
    } catch (e) {
      setVacationError(e instanceof Error ? e.message : "No se pudo eliminar el período.");
    }
  };

  const toggleRequestForm = (periodId: number) => {
    if (requestFormState.openForPeriodId === periodId) {
      dispatchRequestForm({ type: "closed" });
      return;
    }
    dispatchRequestForm({ type: "opened", periodId, form: { legal_period_id: periodId, start_date: "", end_date: "" } });
  };

  const closeRequestForm = () => dispatchRequestForm({ type: "closed" });

  const updateRequestForm = (patch: Partial<CreateVacationRequestDto>) =>
    dispatchRequestForm({ type: "fieldChanged", patch });

  const addVacationRequest = async () => {
    if (!userId) return;
    dispatchRequestForm({ type: "saveStarted" });
    setVacationError(null);
    try {
      const updated = await crearSolicitudVacaciones(userId, requestFormState.form);
      setVacationPeriods((prev) => prev.map((p) => p.id === updated.id ? updated : p));
      dispatchRequestForm({ type: "saveSucceeded" });
    } catch (e) {
      setVacationError(e instanceof Error ? e.message : "No se pudo registrar las vacaciones.");
      dispatchRequestForm({ type: "saveFailed" });
    }
  };

  const annulVacationRequest = async (id: number) => {
    if (!userId || !confirm("¿Anular esta solicitud de vacaciones?")) return;
    setVacationError(null);
    try {
      await anularSolicitudVacaciones(id);
      setVacationPeriods(await obtenerPeriodosVacaciones(userId));
    } catch (e) {
      setVacationError(e instanceof Error ? e.message : "No se pudo anular la solicitud.");
    }
  };

  return {
    vacationPeriods,
    vacationLoading,
    vacationError,
    periodFormState,
    togglePeriodForm,
    closePeriodForm,
    updatePeriodForm,
    addVacationPeriod,
    deleteVacationPeriod,
    requestFormState,
    toggleRequestForm,
    closeRequestForm,
    updateRequestForm,
    addVacationRequest,
    annulVacationRequest,
    load,
    reset,
    clear,
  };
}
