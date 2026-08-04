import { useMemo, useReducer, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { obtenerUsuarios } from "@/modules/tenant/settings/access/services/usuarioService";
import {
  eliminarPerfilLaboral,
  guardarPerfilLaboral,
  obtenerPerfilesLaborales,
} from "../services/employeeProfileService";
import type { EmployeeProfile, UpsertEmployeeProfileDto } from "../types/employeeProfile";
import { defaultContractForm, displayUser, toDateInput } from "../EmpleadosPage/shared";
import { remunerationsKeys } from "./remunerationsKeys";

// editingProfile/form/saving cambian siempre juntos como una sola transición
// (seleccionar o crear → editar formulario → guardar → cerrar), por eso
// viven en un solo useReducer en vez de 3 useState independientes.

interface ContractEditState {
  editingProfile: EmployeeProfile | null;
  form: UpsertEmployeeProfileDto;
  saving: boolean;
}

type ContractEditAction =
  | { type: "started"; profile: EmployeeProfile; form: UpsertEmployeeProfileDto }
  | { type: "closed" }
  | { type: "fieldChanged"; patch: Partial<UpsertEmployeeProfileDto> }
  | { type: "saveStarted" }
  | { type: "saveSucceeded"; profile: EmployeeProfile }
  | { type: "saveFailed" };

const initialContractEditState: ContractEditState = {
  editingProfile: null,
  form: defaultContractForm(),
  saving: false,
};

function contractEditReducer(state: ContractEditState, action: ContractEditAction): ContractEditState {
  switch (action.type) {
    case "started":
      return { editingProfile: action.profile, form: action.form, saving: false };
    case "closed":
      return { editingProfile: null, form: defaultContractForm(), saving: false };
    case "fieldChanged":
      return { ...state, form: { ...state.form, ...action.patch } };
    case "saveStarted":
      return { ...state, saving: true };
    case "saveSucceeded":
      return { ...state, saving: false, editingProfile: action.profile };
    case "saveFailed":
      return { ...state, saving: false };
    default:
      return state;
  }
}

const buildContractFormFromProfile = (profile: EmployeeProfile): UpsertEmployeeProfileDto => ({
  status: profile.status,
  role_type: profile.role_type,
  supervisor_user_id: profile.supervisor_user_id,
  hire_date: toDateInput(profile.hire_date),
  contract_type: profile.contract_type,
  payment_modality: profile.payment_modality,
  weekly_hours: profile.weekly_hours,
  base_salary: profile.base_salary,
  fixed_gratification: profile.fixed_gratification,
  health_provider: profile.health_provider ?? "",
  pension_provider: profile.pension_provider ?? "",
  compensation_fund: profile.compensation_fund ?? "",
  unemployment_insurance: profile.unemployment_insurance ?? "",
  mutual_provider: profile.mutual_provider ?? "",
});

const usuariosKey = ["usuarios", "all"] as const;

/**
 * Listado de colaboradores liquidables + edicion de su contrato. Expone
 * `beginCreate`/`beginEdit`/`beginCancel` como transiciones "locales" (solo
 * tocan este dominio); la orquestacion con salario/previsiones/vacaciones
 * (reset de formularios, carga de historial) vive en `useEmpleadosPage`
 * (composition root), igual que antes del split. `profiles` comparte query
 * key con `useRemuneracionesPage` (misma data, `obtenerPerfilesLaborales`
 * sin params) para no duplicar cache.
 */
export function useEmployeeRoster() {
  const [selectedUserId, setSelectedUserId] = useState<number | "">("");
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [contractEdit, dispatchContractEdit] = useReducer(contractEditReducer, initialContractEditState);

  const { data: usuarios = [], isLoading: loadingUsuarios, error: usuariosError, refetch: refetchUsuarios } = useQuery({
    queryKey: usuariosKey,
    queryFn: obtenerUsuarios,
  });

  const { data: profiles = [], isLoading: loadingProfiles, error: profilesError, refetch: refetchProfiles } = useQuery({
    queryKey: remunerationsKeys.profiles(),
    queryFn: obtenerPerfilesLaborales,
  });

  const loading = loadingUsuarios || loadingProfiles;
  const loadErrorObj = usuariosError ?? profilesError;
  const error = actionError ?? (loadErrorObj ? ((loadErrorObj as Error)?.message || "No se pudo cargar colaboradores.") : null);

  const load = async () => {
    setActionError(null);
    await Promise.all([refetchUsuarios(), refetchProfiles()]);
  };

  const activeUsers = useMemo(() => usuarios.filter((u) => u.estado === "activo"), [usuarios]);
  const profileUserIds = useMemo(() => new Set(profiles.map((p) => p.user_id)), [profiles]);
  const availableUsers = useMemo(
    () => activeUsers.filter((u) => !profileUserIds.has(u.id)),
    [activeUsers, profileUserIds],
  );
  const supervisors = useMemo(
    () => profiles.filter((p) => p.status === "ACTIVE" && p.role_type === "SUPERVISOR"),
    [profiles],
  );

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => {
      const haystack = [p.user.username, p.user.nombre, p.user.apellido, p.user.run, p.user.email, p.supervisor?.nombre, p.supervisor?.apellido].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [profiles, search]);

  const beginCreate = (): EmployeeProfile | null => {
    if (!selectedUserId) return null;
    const fake = { user_id: selectedUserId, id: 0 } as EmployeeProfile;
    dispatchContractEdit({ type: "started", profile: fake, form: defaultContractForm() });
    return fake;
  };

  const beginEdit = (profile: EmployeeProfile) => {
    dispatchContractEdit({ type: "started", profile, form: buildContractFormFromProfile(profile) });
  };

  const beginCancel = () => {
    dispatchContractEdit({ type: "closed" });
    setSelectedUserId("");
  };

  const updateContractForm = <K extends keyof UpsertEmployeeProfileDto>(key: K, value: UpsertEmployeeProfileDto[K]) =>
    dispatchContractEdit({ type: "fieldChanged", patch: { [key]: value } });

  const saveContract = async () => {
    if (!contractEdit.editingProfile) return;
    dispatchContractEdit({ type: "saveStarted" });
    setActionError(null);
    try {
      const saved = await guardarPerfilLaboral(contractEdit.editingProfile.user_id, contractEdit.form);
      await load();
      dispatchContractEdit({ type: "saveSucceeded", profile: saved });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "No se pudo guardar el perfil.");
      dispatchContractEdit({ type: "saveFailed" });
    }
  };

  const deleteProfile = async (profile: EmployeeProfile): Promise<boolean> => {
    if (!confirm(`¿Quitar a ${displayUser(profile.user)} como colaborador liquidable?`)) return false;
    await eliminarPerfilLaboral(profile.user_id);
    await load();
    return contractEdit.editingProfile?.user_id === profile.user_id;
  };

  const isNewProfile = Boolean(contractEdit.editingProfile && contractEdit.editingProfile.id === 0);

  return {
    profiles,
    loading,
    error,
    search,
    setSearch,
    filteredProfiles,
    availableUsers,
    selectedUserId,
    setSelectedUserId,
    load,
    editingProfile: contractEdit.editingProfile,
    contractForm: contractEdit.form,
    contractSaving: contractEdit.saving,
    isNewProfile,
    supervisors,
    updateContractForm,
    saveContract,
    deleteProfile,
    beginCreate,
    beginEdit,
    beginCancel,
  };
}
