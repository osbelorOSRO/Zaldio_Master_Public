import {
  ConflictException,
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { RegisterExternalTenantDto } from './dto/register-external-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import {
  MasterTenantsRepository,
  TenantUpdateFields,
} from './repositories/master-tenants.repository';
import {
  TenantCreateResult,
  TenantPhoneRow,
  TenantPhoneView,
  TenantRow,
  TenantStatus,
  TenantView,
  TenantWaSessionRow,
  TenantWaSessionView,
} from './master.types';
import { MasterRuntimeAdminService } from './master-runtime-admin.service';
import { MasterTenantProvisioningService } from './master-tenant-provisioning.service';
import { MasterAuditLogService } from './master-audit-log.service';

@Injectable()
export class MasterTenantsService {
  constructor(
    private readonly repo: MasterTenantsRepository,
    private readonly runtimeAdmin: MasterRuntimeAdminService,
    private readonly provisioning: MasterTenantProvisioningService,
    private readonly auditLog: MasterAuditLogService,
  ) {}

  async list(): Promise<TenantView[]> {
    const rows = await this.repo.findAllOrderedByCreatedAt();
    return rows.map(mapTenantRow);
  }

  async getById(id: string): Promise<TenantView> {
    const row = await this.findRowById(id);
    return mapTenantRow(row);
  }

  async create(
    dto: CreateTenantDto,
    actorUserId?: number | null,
  ): Promise<TenantCreateResult> {
    const tenantId = dto.id.trim();
    const dbMode = dto.dbMode ?? 'internal';
    const operationalDbName =
      dto.operationalDbName?.trim() ||
      (dbMode === 'internal' ? buildInternalDbName(tenantId) : null);
    let operationalDbHost = dto.operationalDbHost?.trim() || null;
    let adminUsername = '';
    let invitationToken = '';

    await this.assertTenantIdAndSubdomainAvailable(
      tenantId,
      dto.subdomain.trim(),
    );

    if (dbMode === 'external') {
      if (!operationalDbName || !operationalDbHost) {
        throw new BadRequestException(
          'Tenant externo requiere operationalDbName y operationalDbHost',
        );
      }
    } else {
      const provisioned = await this.provisioning.provisionTenantDatabase({
        tenantId,
        databaseName: operationalDbName || buildInternalDbName(tenantId),
      });
      operationalDbHost = operationalDbHost || provisioned.host;
      adminUsername = provisioned.adminUsername;
      invitationToken = provisioned.invitationToken;
    }

    try {
      await this.repo.insertTenant({
        id: tenantId,
        name: dto.name.trim(),
        subdomain: dto.subdomain.trim(),
        dbMode,
        operationalDbName,
        operationalDbHost,
        backendUrl: dto.backendUrl?.trim() || null,
        notes: dto.notes?.trim() || null,
      });
    } catch (error) {
      throw mapPgConflict(error);
    }

    await this.upsertRuntime(tenantId, {
      frontendPublicUrl: dto.frontendPublicUrl,
      websocketPublicUrl: dto.websocketPublicUrl,
      waPublicUrl: dto.waPublicUrl,
    });

    await this.runtimeAdmin.syncTenantBackendRoute(tenantId, dto.backendUrl);
    const tenant = await this.getById(tenantId);
    await this.auditLog.append({
      actorUserId,
      action: 'tenant_created',
      tenantId,
      entityType: 'tenant',
      entityId: tenantId,
      metadata: {
        name: dto.name.trim(),
        subdomain: dto.subdomain.trim(),
        dbMode,
      },
    });
    return { ...tenant, adminUsername, invitationToken };
  }

  registerExternal(
    dto: RegisterExternalTenantDto,
    actorUserId?: number | null,
  ): Promise<TenantCreateResult> {
    return this.create(
      {
        ...dto,
        dbMode: 'external',
      },
      actorUserId,
    );
  }

  async update(
    id: string,
    dto: UpdateTenantDto,
    actorUserId?: number | null,
  ): Promise<TenantView> {
    await this.assertTenantExists(id);

    const fields: TenantUpdateFields = {};
    if (dto.name !== undefined) fields.name = dto.name.trim();
    if (dto.subdomain !== undefined) fields.subdomain = dto.subdomain.trim();
    if (dto.dbMode !== undefined) fields.db_mode = dto.dbMode;
    if (dto.operationalDbName !== undefined) {
      fields.operational_db_name = dto.operationalDbName?.trim() || null;
    }
    if (dto.operationalDbHost !== undefined) {
      fields.operational_db_host = dto.operationalDbHost?.trim() || null;
    }
    if (dto.backendUrl !== undefined) {
      fields.backend_url = dto.backendUrl?.trim() || null;
    }
    if (dto.notes !== undefined) {
      fields.notes = dto.notes?.trim() || null;
    }

    try {
      await this.repo.updateTenant(id, fields);
    } catch (error) {
      throw mapPgConflict(error);
    }

    if (
      dto.frontendPublicUrl !== undefined ||
      dto.websocketPublicUrl !== undefined ||
      dto.waPublicUrl !== undefined
    ) {
      await this.upsertRuntime(id, {
        frontendPublicUrl: dto.frontendPublicUrl,
        websocketPublicUrl: dto.websocketPublicUrl,
        waPublicUrl: dto.waPublicUrl,
      });
    }

    if (dto.backendUrl !== undefined) {
      await this.runtimeAdmin.syncTenantBackendRoute(id, dto.backendUrl);
    }

    await this.auditLog.append({
      actorUserId,
      action: 'tenant_updated',
      tenantId: id,
      entityType: 'tenant',
      entityId: id,
      metadata: dto as Record<string, unknown>,
    });

    return this.getById(id);
  }

  async getStatus(id: string) {
    const tenant = await this.getById(id);
    const runtime = await this.getTenantRuntimeSnapshot(tenant);
    const sessions = await this.getTenantSessionsSnapshot(
      id,
      runtime.waBackend.sessions,
    );
    await this.syncPhonesFromRuntime(id, sessions);
    const phones = await this.getPhones(id);
    return {
      tenant,
      phones,
      runtime: {
        backend: runtime.backend,
        waBackend: {
          configured: runtime.waBackend.configured,
          sessions,
        },
      },
    };
  }

  async getSessions(id: string) {
    const tenant = await this.getById(id);
    const runtime = await this.getTenantRuntimeSnapshot(tenant);
    const sessions = await this.getTenantSessionsSnapshot(
      id,
      runtime.waBackend.sessions,
    );
    await this.syncPhonesFromRuntime(id, sessions);
    const phones = await this.getPhones(id);
    const phoneBySessionId = new Map(
      phones.items
        .filter((item) => item.sessionId)
        .map((item) => [item.sessionId as string, item]),
    );
    return {
      items: sessions.map((session) => ({
        ...session,
        linkedPhone:
          this.extractRuntimePhone(session) ||
          phoneBySessionId.get(session.sessionId)?.phone ||
          null,
        linkedPhoneLabel:
          phoneBySessionId.get(session.sessionId)?.label || null,
      })),
      total: sessions.length,
    };
  }

  async createSession(
    tenantId: string,
    input: {
      sessionId: string;
      authFolder?: string;
      start?: boolean;
      phone?: string;
      label?: string;
    },
    actorUserId?: number | null,
  ) {
    const tenant = await this.getById(tenantId);
    const session = await this.runtimeAdmin.createTenantSession(tenant, input);

    if (session) {
      await this.upsertTenantWaSessions(tenantId, [session]);
    }

    if (input.phone) {
      await this.upsertPhone(tenantId, {
        phone: input.phone,
        label: input.label,
        sessionId: input.sessionId,
      });
    }

    if (session && this.extractRuntimePhone(session)) {
      await this.syncPhonesFromRuntime(tenantId, [session]);
    }

    await this.auditLog.append({
      actorUserId,
      action: 'tenant_session_created',
      tenantId,
      entityType: 'tenant_session',
      entityId: input.sessionId,
      metadata: {
        start: input.start ?? false,
        phone: input.phone ?? null,
        label: input.label ?? null,
      },
    });

    return {
      session,
      phones: await this.getPhones(tenantId),
    };
  }

  async runSessionCommand(
    tenantId: string,
    sessionId: string,
    command: 'start' | 'restart' | 'logout',
    actorUserId?: number | null,
  ) {
    const tenant = await this.getById(tenantId);
    const result = await this.runtimeAdmin.runTenantSessionCommand(
      sessionId,
      command,
    );
    const runtime = await this.getTenantRuntimeSnapshot(tenant);
    const sessions = await this.getTenantSessionsSnapshot(
      tenantId,
      runtime.waBackend.sessions,
    );
    await this.syncPhonesFromRuntime(tenantId, sessions);
    await this.auditLog.append({
      actorUserId,
      action: 'tenant_session_command',
      tenantId,
      entityType: 'tenant_session',
      entityId: sessionId,
      metadata: { command },
    });
    return {
      result,
      sessions: await this.getSessions(tenantId),
    };
  }

  async deleteSession(
    tenantId: string,
    sessionId: string,
    actorUserId?: number | null,
  ) {
    const tenant = await this.getById(tenantId);
    const targetSessionId = sessionId.trim();
    const sessions = await this.getSessions(tenantId);
    const target = sessions.items.find(
      (item) => item.sessionId === targetSessionId,
    );

    if (!target) {
      throw new NotFoundException(
        `Sesión ${targetSessionId} no existe para ${tenantId}`,
      );
    }
    if (target.isDefault) {
      throw new BadRequestException(
        'La sesión predeterminada no se puede eliminar',
      );
    }

    await this.runtimeAdmin.deleteTenantSession(targetSessionId);
    await this.repo.clearPhoneSession(tenant.id, targetSessionId);
    await this.repo.deletePersistedSession(tenant.id, targetSessionId);

    await this.auditLog.append({
      actorUserId,
      action: 'tenant_session_deleted',
      tenantId,
      entityType: 'tenant_session',
      entityId: targetSessionId,
      metadata: {},
    });

    return {
      deleted: true,
      sessionId: targetSessionId,
      sessions: await this.getSessions(tenantId),
      phones: await this.getPhones(tenantId),
    };
  }

  async getPhones(
    id: string,
  ): Promise<{ items: TenantPhoneView[]; total: number }> {
    await this.assertTenantExists(id);
    const rows = await this.repo.findPhones(id);

    return {
      items: rows.map(mapTenantPhoneRow),
      total: rows.length,
    };
  }

  async replacePhones(
    tenantId: string,
    items: Array<{ phone: string; label?: string; sessionId?: string }>,
    actorUserId?: number | null,
  ): Promise<{ items: TenantPhoneView[]; total: number }> {
    await this.assertTenantExists(tenantId);
    const normalized = Array.from(
      new Map(
        (items || [])
          .map((item) => ({
            phone: normalizePhone(item.phone),
            label: item.label?.trim() || null,
            sessionId: item.sessionId?.trim() || null,
          }))
          .filter((item) => item.phone)
          .map((item) => [item.phone, item]),
      ).values(),
    );

    const sessionIds = normalized
      .map((item) => item.sessionId)
      .filter((value): value is string => Boolean(value));
    if (new Set(sessionIds).size !== sessionIds.length) {
      throw new BadRequestException(
        'sessionId duplicado en lista de telefonos',
      );
    }

    await this.repo.deleteAllPhones(tenantId);

    for (const item of normalized) {
      await this.upsertPhone(tenantId, item);
    }

    await this.auditLog.append({
      actorUserId,
      action: 'tenant_phones_replaced',
      tenantId,
      entityType: 'tenant_phone',
      entityId: tenantId,
      metadata: { total: normalized.length },
    });

    return this.getPhones(tenantId);
  }

  suspend(id: string, actorUserId?: number | null): Promise<TenantView> {
    return this.changeStatus(id, 'suspended', actorUserId);
  }

  reactivate(id: string, actorUserId?: number | null): Promise<TenantView> {
    return this.changeStatus(id, 'active', actorUserId);
  }

  archive(id: string, actorUserId?: number | null): Promise<TenantView> {
    return this.changeStatus(id, 'archived', actorUserId);
  }

  private async changeStatus(
    id: string,
    status: TenantStatus,
    actorUserId?: number | null,
  ): Promise<TenantView> {
    const row = await this.repo.updateStatus(id, status);

    if (!row) {
      throw new NotFoundException(`Tenant ${id} no existe`);
    }

    await this.auditLog.append({
      actorUserId,
      action: 'tenant_status_changed',
      tenantId: id,
      entityType: 'tenant',
      entityId: id,
      metadata: { status },
    });

    return this.getById(id);
  }

  private async upsertRuntime(
    tenantId: string,
    runtime: {
      frontendPublicUrl?: string;
      websocketPublicUrl?: string;
      waPublicUrl?: string;
    },
  ): Promise<void> {
    await this.repo.upsertRuntime(tenantId, {
      frontendPublicUrl: runtime.frontendPublicUrl?.trim() || null,
      websocketPublicUrl: runtime.websocketPublicUrl?.trim() || null,
      waPublicUrl: runtime.waPublicUrl?.trim() || null,
    });
  }

  private async upsertPhone(
    tenantId: string,
    item: { phone: string; label?: string | null; sessionId?: string | null },
  ): Promise<void> {
    const phone = normalizePhone(item.phone);
    if (!phone) return;
    const sessionId = item.sessionId?.trim() || null;

    if (sessionId) {
      await this.repo.releasePhoneSession(sessionId, tenantId, phone);
    }

    await this.repo.upsertPhone(
      tenantId,
      phone,
      item.label?.trim() || null,
      sessionId,
    );
  }

  private async getTenantRuntimeSnapshot(tenant: TenantView): Promise<{
    backend: {
      configured: boolean;
      apiOk: boolean | null;
      dbOk: boolean | null;
    };
    waBackend: {
      configured: boolean;
      sessions: Array<{
        sessionId: string;
        tenantId?: string | null;
        authFolder?: string;
        backendUrl?: string | null;
        started?: boolean;
        phase?: string;
        isDefault?: boolean;
        health?: Record<string, unknown> | null;
      }>;
    };
  }> {
    const backend = {
      configured: Boolean(tenant.backendUrl),
      apiOk: tenant.backendUrl ? false : null,
      dbOk: tenant.backendUrl ? false : null,
    };

    try {
      return await this.runtimeAdmin.getTenantStatus(tenant);
    } catch (error) {
      return {
        backend,
        waBackend: {
          configured: this.runtimeAdmin.isWaAdminConfigured(),
          sessions: [],
        },
      };
    }
  }

  private async getTenantSessionsSnapshot(
    tenantId: string,
    runtimeSessions: Array<{
      sessionId: string;
      tenantId?: string | null;
      authFolder?: string;
      backendUrl?: string | null;
      started?: boolean;
      phase?: string;
      isDefault?: boolean;
      health?: Record<string, unknown> | null;
    }> = [],
  ): Promise<TenantWaSessionView[]> {
    const liveSessions = runtimeSessions.filter(
      (session) => session.tenantId === tenantId,
    );
    if (liveSessions.length > 0) {
      await this.upsertTenantWaSessions(tenantId, liveSessions);
    }

    return this.getPersistedTenantSessions(tenantId);
  }

  private async getPersistedTenantSessions(
    tenantId: string,
  ): Promise<TenantWaSessionView[]> {
    const rows = await this.repo.findPersistedSessions(tenantId);
    return rows.map(mapTenantWaSessionRow);
  }

  private async upsertTenantWaSessions(
    tenantId: string,
    sessions: Array<{
      sessionId: string;
      tenantId?: string | null;
      authFolder?: string;
      backendUrl?: string | null;
      started?: boolean;
      phase?: string;
      isDefault?: boolean;
      health?: Record<string, unknown> | null;
    }>,
  ): Promise<void> {
    for (const session of sessions) {
      if (!session.sessionId) continue;
      const resolvedTenantId = session.tenantId?.trim() || tenantId;
      if (!resolvedTenantId) continue;
      await this.repo.upsertWaSession({
        tenantId: resolvedTenantId,
        sessionId: session.sessionId.trim(),
        authFolder: session.authFolder?.trim() || session.sessionId.trim(),
        backendUrl: session.backendUrl?.trim() || null,
        started: session.started === true,
        phase: session.phase?.trim() || 'UNKNOWN',
        isDefault: session.isDefault === true,
        healthJson: session.health ? JSON.stringify(session.health) : null,
      });
    }
  }

  private async syncPhonesFromRuntime(
    tenantId: string,
    sessions: Array<{
      sessionId: string;
      health?: Record<string, unknown> | null;
    }>,
  ): Promise<void> {
    if (!sessions.length) return;

    const existingPhones = await this.getPhones(tenantId);
    const phoneBySessionId = new Map(
      existingPhones.items
        .filter((item) => item.sessionId)
        .map((item) => [item.sessionId as string, item]),
    );

    for (const session of sessions) {
      const runtimePhone = this.extractRuntimePhone(session);
      if (!runtimePhone) continue;

      const existing = phoneBySessionId.get(session.sessionId);
      if (existing?.phone === runtimePhone) continue;

      await this.upsertPhone(tenantId, {
        phone: runtimePhone,
        label: existing?.label || null,
        sessionId: session.sessionId,
      });
    }
  }

  private extractRuntimePhone(session: {
    health?: Record<string, unknown> | null;
  }): string | null {
    const raw = session.health?.['numero'];
    if (typeof raw !== 'string') return null;
    const phone = normalizePhone(raw);
    return phone || null;
  }

  private async assertTenantExists(id: string): Promise<void> {
    await this.findRowById(id);
  }

  private async assertTenantIdAndSubdomainAvailable(
    tenantId: string,
    subdomain: string,
  ): Promise<void> {
    const rows = await this.repo.findByIdOrSubdomain(tenantId, subdomain);
    if (rows.length > 0) {
      throw new ConflictException('Tenant duplicado por id o subdominio');
    }
  }

  private async findRowById(id: string): Promise<TenantRow> {
    const row = await this.repo.findById(id);
    if (!row) {
      throw new NotFoundException(`Tenant ${id} no existe`);
    }
    return row;
  }
}

const mapPgConflict = (error: unknown): ConflictException => {
  const code = (error as { code?: string })?.code;
  if (code === '23505') {
    return new ConflictException('Tenant duplicado por id o subdominio');
  }
  throw error;
};

const asIso = (value: Date | string | null): string | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const buildInternalDbName = (tenantId: string): string =>
  `tenant_${tenantId.replace(/-/g, '_')}`;

const normalizePhone = (value: string): string =>
  String(value || '')
    .replace(/[^\d]/g, '')
    .trim();

export const mapTenantRow = (row: TenantRow): TenantView => ({
  id: row.id,
  name: row.name,
  subdomain: row.subdomain,
  status: row.status,
  dbMode: row.db_mode,
  operationalDbName: row.operational_db_name,
  operationalDbHost: row.operational_db_host,
  backendUrl: row.backend_url,
  notes: row.notes,
  archivedAt: asIso(row.archived_at),
  createdAt: asIso(row.created_at)!,
  updatedAt: asIso(row.updated_at)!,
  runtime: {
    frontendPublicUrl: row.frontend_public_url,
    websocketPublicUrl: row.websocket_public_url,
    waPublicUrl: row.wa_public_url,
  },
});

const mapTenantPhoneRow = (row: TenantPhoneRow): TenantPhoneView => ({
  phone: row.phone_e164,
  label: row.label,
  sessionId: row.session_id,
  createdAt: asIso(row.created_at)!,
  updatedAt: asIso(row.updated_at)!,
});

const mapTenantWaSessionRow = (
  row: TenantWaSessionRow,
): TenantWaSessionView => ({
  sessionId: row.session_id,
  tenantId: row.tenant_id,
  authFolder: row.auth_folder,
  backendUrl: row.backend_url,
  started: row.started,
  phase: row.phase,
  isDefault: row.is_default,
  health: normalizeJsonObject(row.health),
  createdAt: asIso(row.created_at)!,
  updatedAt: asIso(row.updated_at)!,
});

const normalizeJsonObject = (
  value: unknown,
): Record<string, unknown> | null => {
  if (!value) return null;
  if (typeof value === 'object') return value as Record<string, unknown>;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
};
