export type TenantStatus = 'active' | 'suspended' | 'archived';
export type TenantDbMode = 'internal' | 'external';

export type TenantRow = {
  id: string;
  name: string;
  subdomain: string;
  status: TenantStatus;
  db_mode: TenantDbMode;
  operational_db_name: string | null;
  operational_db_host: string | null;
  backend_url: string | null;
  notes: string | null;
  archived_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
  frontend_public_url: string | null;
  websocket_public_url: string | null;
  wa_public_url: string | null;
};

export type TenantView = {
  id: string;
  name: string;
  subdomain: string;
  status: TenantStatus;
  dbMode: TenantDbMode;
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

export type TenantPhoneRow = {
  tenant_id: string;
  phone_e164: string;
  label: string | null;
  session_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

export type TenantPhoneView = {
  phone: string;
  label: string | null;
  sessionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TenantWaSessionRow = {
  tenant_id: string;
  session_id: string;
  auth_folder: string;
  backend_url: string | null;
  started: boolean;
  phase: string;
  is_default: boolean;
  health: Record<string, unknown> | null;
  created_at: Date | string;
  updated_at: Date | string;
};

export type TenantWaSessionView = {
  sessionId: string;
  tenantId: string;
  authFolder: string;
  backendUrl: string | null;
  started: boolean;
  phase: string;
  isDefault: boolean;
  health: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
};

export type TenantCreateResult = TenantView & {
  adminUsername: string;
  invitationToken: string;
};
