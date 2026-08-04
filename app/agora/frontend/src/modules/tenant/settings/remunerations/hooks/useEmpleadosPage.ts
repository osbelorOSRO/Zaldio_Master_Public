import { useEmployeeRoster } from "./useEmployeeRoster";
import { useSalaryHistory } from "./useSalaryHistory";
import { usePrevisionesHistory } from "./usePrevisionesHistory";
import { useVacationManagement } from "./useVacationManagement";
import type { EmployeeProfile } from "../types/employeeProfile";

/**
 * Composition root de la página de Empleados: colaboradores/contrato
 * (useEmployeeRoster) + los 3 historiales del colaborador en edición
 * (useSalaryHistory, usePrevisionesHistory, useVacationManagement). Cada
 * sub-hook es dueño de su propio estado; este hook solo orquesta las
 * transiciones que cruzan los 4 dominios (abrir edición → resetear
 * formularios + cargar historiales; cancelar/crear → resetear + limpiar).
 */
export function useEmpleadosPage() {
  const roster = useEmployeeRoster();
  const userId = roster.editingProfile?.user_id ?? null;

  const salary = useSalaryHistory({ userId, onProfileChanged: roster.load });
  const previsiones = usePrevisionesHistory({ userId, onProfileChanged: roster.load });
  const vacation = useVacationManagement({ userId, hireDate: roster.contractForm.hire_date });

  const resetEmployeeDetailForms = () => {
    salary.reset();
    previsiones.reset();
    vacation.reset();
  };

  const clearEmployeeDetailData = () => {
    salary.clear();
    previsiones.clear();
    vacation.clear();
  };

  const startCreate = () => {
    const fake = roster.beginCreate();
    if (!fake) return;
    resetEmployeeDetailForms();
    clearEmployeeDetailData();
  };

  const startEdit = (profile: EmployeeProfile) => {
    roster.beginEdit(profile);
    resetEmployeeDetailForms();
    void Promise.all([
      salary.load(profile.user_id),
      previsiones.load(profile.user_id),
      vacation.load(profile.user_id),
    ]);
  };

  const cancelEdit = () => {
    roster.beginCancel();
    resetEmployeeDetailForms();
    clearEmployeeDetailData();
  };

  const deleteProfile = async (profile: EmployeeProfile) => {
    const wasEditingThis = await roster.deleteProfile(profile);
    if (wasEditingThis) cancelEdit();
  };

  return {
    profiles: roster.profiles,
    loading: roster.loading,
    error: roster.error,
    search: roster.search,
    setSearch: roster.setSearch,
    filteredProfiles: roster.filteredProfiles,
    availableUsers: roster.availableUsers,
    selectedUserId: roster.selectedUserId,
    setSelectedUserId: roster.setSelectedUserId,
    startCreate,
    startEdit,
    deleteProfile,

    editingProfile: roster.editingProfile,
    contractForm: roster.contractForm,
    contractSaving: roster.contractSaving,
    isNewProfile: roster.isNewProfile,
    supervisors: roster.supervisors,
    updateContractForm: roster.updateContractForm,
    cancelEdit,
    saveContract: roster.saveContract,

    salaryHistory: salary.salaryHistory,
    salaryLoading: salary.salaryLoading,
    salaryError: salary.salaryError,
    salaryFormState: salary.salaryFormState,
    toggleSalaryForm: salary.toggleSalaryForm,
    closeSalaryForm: salary.closeSalaryForm,
    updateSalaryForm: salary.updateSalaryForm,
    addSalaryEntry: salary.addSalaryEntry,
    deleteSalaryEntry: salary.deleteSalaryEntry,

    previsionesHistory: previsiones.previsionesHistory,
    previsionesLoading: previsiones.previsionesLoading,
    previsionesError: previsiones.previsionesError,
    previsionesFormState: previsiones.previsionesFormState,
    togglePrevisionesForm: previsiones.togglePrevisionesForm,
    closePrevisionesForm: previsiones.closePrevisionesForm,
    updatePrevisionesForm: previsiones.updatePrevisionesForm,
    addPrevisionesEntry: previsiones.addPrevisionesEntry,
    deletePrevisionesEntry: previsiones.deletePrevisionesEntry,

    vacationPeriods: vacation.vacationPeriods,
    vacationLoading: vacation.vacationLoading,
    vacationError: vacation.vacationError,
    periodFormState: vacation.periodFormState,
    togglePeriodForm: vacation.togglePeriodForm,
    closePeriodForm: vacation.closePeriodForm,
    updatePeriodForm: vacation.updatePeriodForm,
    addVacationPeriod: vacation.addVacationPeriod,
    deleteVacationPeriod: vacation.deleteVacationPeriod,
    requestFormState: vacation.requestFormState,
    toggleRequestForm: vacation.toggleRequestForm,
    closeRequestForm: vacation.closeRequestForm,
    updateRequestForm: vacation.updateRequestForm,
    addVacationRequest: vacation.addVacationRequest,
    annulVacationRequest: vacation.annulVacationRequest,
  };
}
