import { z } from 'zod';

// ─── Enums compartidos ───────────────────────────────────────────────────────

export const TenantStatusSchema = z.enum(['active', 'suspended', 'archived']);
export const TenantDbModeSchema = z.enum(['internal', 'external']);

export type TenantStatus = z.infer<typeof TenantStatusSchema>;
export type TenantDbMode = z.infer<typeof TenantDbModeSchema>;

// ─── Master → Tenant: POST /internal/master/usuarios ────────────────────────
// Master (4002) llama al tenant (4001) para preregistrar un usuario.

export const MasterPreregistrarUsuarioSchema = z.object({
  username: z.string().max(100).regex(/^[a-zA-Z0-9_.-]+$/),
  rolId:    z.number().int().min(1),
});

export type MasterPreregistrarUsuario = z.infer<typeof MasterPreregistrarUsuarioSchema>;

// ─── Tenant → Master: respuesta de GET /internal/master/usuarios ─────────────
// Shape que el tenant devuelve y master parsea.

export const TenantUserViewSchema = z.object({
  id:       z.number().int(),
  username: z.string(),
  nombre:   z.string().nullable(),
  apellido: z.string().nullable(),
  run:      z.string().nullable(),
  email:    z.string().nullable(),
  telefono: z.string().nullable(),
  rol:      z.object({ id: z.number().nullable(), nombre: z.string().nullable() }).nullable(),
  estado:   z.string(),
});

export type TenantUserView = z.infer<typeof TenantUserViewSchema>;

// ─── Master → Tenant: PATCH /internal/master/usuarios/:id ────────────────────
// Master (4002) llama al tenant (4001) para editar los campos de un usuario.

export const MasterUpdateUsuarioSchema = z.object({
  nombre:   z.string().max(120).optional(),
  apellido: z.string().max(120).optional(),
  run:      z.string().max(20).optional(),
  email:    z.string().email().max(200).optional(),
  telefono: z.string().max(30).optional(),
  rolId:    z.number().int().min(1).optional(),
});

export type MasterUpdateUsuario = z.infer<typeof MasterUpdateUsuarioSchema>;

// ─── Master panel → Master backend: POST /tenants ────────────────────────────

export const MasterCreateTenantSchema = z.object({
  id:                z.string().max(30).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name:              z.string().max(120),
  subdomain:         z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  dbMode:            TenantDbModeSchema.optional(),
  operationalDbName: z.string().max(120).optional(),
  operationalDbHost: z.string().max(255).optional(),
  backendUrl:        z.string().url().optional(),
  notes:             z.string().optional(),
  frontendPublicUrl: z.string().url().optional(),
  websocketPublicUrl:z.string().url().optional(),
  waPublicUrl:       z.string().url().optional(),
});

export type MasterCreateTenant = z.infer<typeof MasterCreateTenantSchema>;

// ─── Master panel → Master backend: PATCH /tenants/:id ──────────────────────

export const MasterUpdateTenantSchema = MasterCreateTenantSchema.partial();
export type MasterUpdateTenant = z.infer<typeof MasterUpdateTenantSchema>;

// ─── Master panel → Master backend: POST /tenants/external-db ───────────────

export const MasterRegisterExternalTenantSchema = z.object({
  id:                z.string().max(30).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name:              z.string().max(120),
  subdomain:         z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  operationalDbName: z.string().max(120),
  operationalDbHost: z.string().max(255),
  backendUrl:        z.string().url().optional(),
  notes:             z.string().optional(),
  frontendPublicUrl: z.string().url().optional(),
  websocketPublicUrl:z.string().url().optional(),
  waPublicUrl:       z.string().url().optional(),
});

export type MasterRegisterExternalTenant = z.infer<typeof MasterRegisterExternalTenantSchema>;

// ─── Master panel → Master backend: POST /tenants/:id/sessions ──────────────

export const MasterCreateTenantSessionSchema = z.object({
  sessionId:  z.string().max(120),
  authFolder: z.string().max(255).optional(),
  start:      z.boolean().optional(),
  phone:      z.string().regex(/^\+?[0-9]{8,20}$/).optional(),
  label:      z.string().max(120).optional(),
});

export type MasterCreateTenantSession = z.infer<typeof MasterCreateTenantSessionSchema>;

// ─── Master panel → Master backend: POST /tenants/:id/phones ────────────────

export const MasterTenantPhoneItemSchema = z.object({
  phone:     z.string().regex(/^\+?[0-9]{8,20}$/),
  label:     z.string().max(120).optional(),
  sessionId: z.string().max(120).optional(),
});

export const MasterUpdateTenantPhonesSchema = z.object({
  items: z.array(MasterTenantPhoneItemSchema).max(20),
});

export type MasterTenantPhoneItem   = z.infer<typeof MasterTenantPhoneItemSchema>;
export type MasterUpdateTenantPhones= z.infer<typeof MasterUpdateTenantPhonesSchema>;

// ─── Master backend responses ────────────────────────────────────────────────

export const TenantRuntimeSchema = z.object({
  frontendPublicUrl:  z.string().nullable(),
  websocketPublicUrl: z.string().nullable(),
  waPublicUrl:        z.string().nullable(),
});

export const TenantViewSchema = z.object({
  id:                z.string(),
  name:              z.string(),
  subdomain:         z.string(),
  status:            TenantStatusSchema,
  dbMode:            TenantDbModeSchema,
  operationalDbName: z.string().nullable(),
  operationalDbHost: z.string().nullable(),
  backendUrl:        z.string().nullable(),
  notes:             z.string().nullable(),
  archivedAt:        z.string().nullable(),
  createdAt:         z.string(),
  updatedAt:         z.string(),
  runtime:           TenantRuntimeSchema,
});

export type TenantView = z.infer<typeof TenantViewSchema>;

export const TenantCreateResultSchema = TenantViewSchema.extend({
  adminUsername:   z.string(),
  invitationToken: z.string(),
});

export type TenantCreateResult = z.infer<typeof TenantCreateResultSchema>;

export const TenantWaSessionViewSchema = z.object({
  sessionId:  z.string(),
  tenantId:   z.string(),
  authFolder: z.string(),
  backendUrl: z.string().nullable(),
  started:    z.boolean(),
  phase:      z.string(),
  isDefault:  z.boolean(),
  health:     z.record(z.string(), z.unknown()).nullable(),
  createdAt:  z.string(),
  updatedAt:  z.string(),
});

export type TenantWaSessionView = z.infer<typeof TenantWaSessionViewSchema>;

export const TenantPhoneViewSchema = z.object({
  phone:     z.string(),
  label:     z.string().nullable(),
  sessionId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TenantPhoneView = z.infer<typeof TenantPhoneViewSchema>;
