import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";

export type MasterTenant = {
  id: string;
  name: string;
  subdomain: string;
  status: "active" | "suspended" | "archived";
  dbMode: "internal" | "external";
  operationalDbName: string | null;
  operationalDbHost: string | null;
  backendUrl: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  runtime: {
    frontendPublicUrl: string | null;
    websocketPublicUrl: string | null;
    waPublicUrl: string | null;
  };
};

export type MasterTenantPhone = {
  phone: string;
  label: string | null;
  sessionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MasterTenantSession = {
  sessionId: string;
  tenantId?: string | null;
  authFolder?: string;
  backendUrl?: string | null;
  started?: boolean;
  phase?: string;
  isDefault?: boolean;
  health?: Record<string, unknown>;
  linkedPhone?: string | null;
  linkedPhoneLabel?: string | null;
};

export type MasterTenantStatus = {
  tenant: MasterTenant;
  phones: {
    items: MasterTenantPhone[];
    total: number;
  };
  runtime: {
    backend: {
      configured: boolean;
      apiOk: boolean | null;
      dbOk: boolean | null;
    };
    waBackend: {
      configured: boolean;
      sessions: MasterTenantSession[];
    };
  };
};

export type CreateMasterTenantInput = {
  id: string;
  name: string;
  subdomain: string;
  dbMode: "internal" | "external";
  operationalDbName?: string;
  operationalDbHost?: string;
  backendUrl?: string;
  notes?: string;
  frontendPublicUrl?: string;
  websocketPublicUrl?: string;
  waPublicUrl?: string;
};

export type MasterTenantCreateResult = MasterTenant & {
  adminUsername: string;
  invitationToken: string;
};

export type ReplaceMasterTenantPhonesInput = Array<{
  phone: string;
  label?: string;
  sessionId?: string;
}>;

export type CreateMasterTenantSessionInput = {
  sessionId: string;
  authFolder?: string;
  start?: boolean;
  phone?: string;
  label?: string;
};

const API_URL = env.apiUrl;

export const listMasterTenants = async (): Promise<MasterTenant[]> => {
  const response = await apiClient.get(`${API_URL}/api/master/tenants`);
  return response.data;
};

export const createMasterTenant = async (
  payload: CreateMasterTenantInput,
): Promise<MasterTenantCreateResult> => {
  const endpoint =
    payload.dbMode === "external" ? `${API_URL}/api/master/tenants/external-db` : `${API_URL}/api/master/tenants`;
  const response = await apiClient.post(endpoint, payload);
  return response.data;
};

export const getMasterTenantStatus = async (
  tenantId: string,
): Promise<MasterTenantStatus> => {
  const response = await apiClient.get(`${API_URL}/api/master/tenants/${tenantId}/status`);
  return response.data;
};

export const replaceMasterTenantPhones = async (
  tenantId: string,
  items: ReplaceMasterTenantPhonesInput,
): Promise<{ items: MasterTenantPhone[]; total: number }> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/phones`,
    { items },
  );
  return response.data;
};

export const createMasterTenantSession = async (
  tenantId: string,
  payload: CreateMasterTenantSessionInput,
): Promise<{
  session: MasterTenantSession | null;
  phones: { items: MasterTenantPhone[]; total: number };
}> => {
  const response = await apiClient.post(`${API_URL}/api/master/tenants/${tenantId}/sessions`, payload);
  return response.data;
};

export const runMasterTenantSessionCommand = async (
  tenantId: string,
  sessionId: string,
  command: "start" | "restart" | "logout",
): Promise<{
  result: Record<string, unknown> | null;
  sessions: { items: MasterTenantSession[]; total: number };
}> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/sessions/${sessionId}/${command}`,
    {},
  );
  return response.data;
};

export const deleteMasterTenantSession = async (
  tenantId: string,
  sessionId: string,
): Promise<{
  deleted: boolean;
  sessionId: string;
  sessions: { items: MasterTenantSession[]; total: number };
  phones: { items: MasterTenantPhone[]; total: number };
}> => {
  const response = await apiClient.delete(
    `${API_URL}/api/master/tenants/${tenantId}/sessions/${sessionId}`,
  );
  return response.data;
};

export const suspendMasterTenant = async (tenantId: string): Promise<MasterTenant> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/suspend`,
    {},
  );
  return response.data;
};

export const reactivateMasterTenant = async (tenantId: string): Promise<MasterTenant> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/reactivate`,
    {},
  );
  return response.data;
};

export const archiveMasterTenant = async (tenantId: string): Promise<MasterTenant> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/archive`,
    {},
  );
  return response.data;
};

// ── Gestión de usuarios del tenant ──────────────────────────────────────

export type TenantUser = {
  id: number;
  username: string;
  nombre: string | null;
  apellido: string | null;
  run: string | null;
  email: string | null;
  telefono: string | null;
  rol: { id: number | null; nombre: string | null } | null;
  estado: string;
};

/**
 * Campos editables de un usuario de tenant gestionado desde master.
 * Equivalente al contrato `MasterUpdateUsuario` (`@agora/contracts/master`),
 * replicado localmente porque el frontend no consume ese paquete.
 */
export type MasterUpdateUsuario = {
  nombre?: string;
  apellido?: string;
  run?: string;
  email?: string;
  telefono?: string;
  rolId?: number;
};

export type TenantUserTokenResult = {
  message: string;
  invitationToken?: string;
  resetToken?: string;
  bypassToken?: string;
  expiresAt?: string;
};

export const listTenantUsuarios = async (tenantId: string): Promise<TenantUser[]> => {
  const response = await apiClient.get(`${API_URL}/api/master/tenants/${tenantId}/usuarios`);
  return response.data;
};

export const preregistrarTenantUsuario = async (
  tenantId: string,
  username: string,
  rolId: number,
): Promise<TenantUserTokenResult> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/usuarios`,
    { username, rolId },
  );
  return response.data;
};

export const updateTenantUser = async (
  tenantId: string,
  userId: number,
  fields: MasterUpdateUsuario,
): Promise<TenantUser> => {
  const response = await apiClient.patch(
    `${API_URL}/api/master/tenants/${tenantId}/usuarios/${userId}`,
    fields,
  );
  return response.data;
};

export const resetTenantUsuarioPassword = async (
  tenantId: string,
  userId: number,
): Promise<TenantUserTokenResult> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/usuarios/${userId}/reset-password`,
    {},
  );
  return response.data;
};

export const resetTenantUsuario2FA = async (
  tenantId: string,
  userId: number,
): Promise<TenantUserTokenResult> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/usuarios/${userId}/reset-2fa`,
    {},
  );
  return response.data;
};

export const desbloquearTenantUsuario = async (
  tenantId: string,
  userId: number,
): Promise<{ message: string }> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/usuarios/${userId}/desbloquear`,
    {},
  );
  return response.data;
};

export const regenerarInvitacionTenantUsuario = async (
  tenantId: string,
  userId: number,
): Promise<TenantUserTokenResult> => {
  const response = await apiClient.post(
    `${API_URL}/api/master/tenants/${tenantId}/usuarios/${userId}/regenerar-invitacion`,
    {},
  );
  return response.data;
};
