import { ConflictException, NotFoundException } from '@nestjs/common';
import { MasterTenantsRepository } from './repositories/master-tenants.repository';
import { MasterAuditLogService } from './master-audit-log.service';
import { MasterRuntimeAdminService } from './master-runtime-admin.service';
import { MasterTenantProvisioningService } from './master-tenant-provisioning.service';
import { MasterTenantsService } from './master-tenants.service';

const TENANT_A_ROW = {
  id: 'tenant-a',
  name: 'Tenant A',
  subdomain: 'tenant-a',
  status: 'active',
  db_mode: 'internal',
  operational_db_name: 'tenant_a',
  operational_db_host: 'postgres',
  backend_url: 'http://backend-tenant-a:4001',
  notes: null,
  archived_at: null,
  created_at: '2026-06-09T00:00:00.000Z',
  updated_at: '2026-06-09T00:00:00.000Z',
  frontend_public_url: 'https://tenant-a.agora.app',
  websocket_public_url: 'https://tenant-a.agora.app/socket.io',
  wa_public_url: 'https://tenant-a.agora.app/wa',
};

describe('MasterTenantsService', () => {
  let service: MasterTenantsService;
  let repo: {
    findAllOrderedByCreatedAt: jest.Mock;
    findById: jest.Mock;
    findByIdOrSubdomain: jest.Mock;
    insertTenant: jest.Mock;
    updateTenant: jest.Mock;
    updateStatus: jest.Mock;
    upsertRuntime: jest.Mock;
    findPhones: jest.Mock;
    deleteAllPhones: jest.Mock;
    releasePhoneSession: jest.Mock;
    upsertPhone: jest.Mock;
    findPersistedSessions: jest.Mock;
    upsertWaSession: jest.Mock;
    deletePersistedSession: jest.Mock;
    clearPhoneSession: jest.Mock;
  };
  let runtimeAdmin: {
    syncTenantBackendRoute: jest.Mock;
    getTenantStatus: jest.Mock;
    listTenantSessions: jest.Mock;
    createTenantSession: jest.Mock;
    runTenantSessionCommand: jest.Mock;
    deleteTenantSession: jest.Mock;
  };
  let provisioning: {
    provisionTenantDatabase: jest.Mock;
  };
  let auditLog: {
    append: jest.Mock;
  };

  beforeEach(() => {
    repo = {
      findAllOrderedByCreatedAt: jest.fn(),
      findById: jest.fn(),
      findByIdOrSubdomain: jest.fn().mockResolvedValue([]),
      insertTenant: jest.fn().mockResolvedValue(undefined),
      updateTenant: jest.fn().mockResolvedValue(undefined),
      updateStatus: jest.fn(),
      upsertRuntime: jest.fn().mockResolvedValue(undefined),
      findPhones: jest.fn().mockResolvedValue([]),
      deleteAllPhones: jest.fn().mockResolvedValue(undefined),
      releasePhoneSession: jest.fn().mockResolvedValue(undefined),
      upsertPhone: jest.fn().mockResolvedValue(undefined),
      findPersistedSessions: jest.fn().mockResolvedValue([]),
      upsertWaSession: jest.fn().mockResolvedValue(undefined),
      deletePersistedSession: jest.fn().mockResolvedValue(undefined),
      clearPhoneSession: jest.fn().mockResolvedValue(undefined),
    };
    runtimeAdmin = {
      syncTenantBackendRoute: jest.fn(),
      getTenantStatus: jest.fn(),
      listTenantSessions: jest.fn(),
      createTenantSession: jest.fn(),
      runTenantSessionCommand: jest.fn(),
      deleteTenantSession: jest.fn(),
    };
    provisioning = {
      provisionTenantDatabase: jest.fn(),
    };
    auditLog = {
      append: jest.fn().mockResolvedValue(undefined),
    };
    service = new MasterTenantsService(
      repo as unknown as MasterTenantsRepository,
      runtimeAdmin as unknown as MasterRuntimeAdminService,
      provisioning as unknown as MasterTenantProvisioningService,
      auditLog as unknown as MasterAuditLogService,
    );
  });

  it('lista tenants mapeando runtime', async () => {
    repo.findAllOrderedByCreatedAt.mockResolvedValue([TENANT_A_ROW]);

    const result = await service.list();

    expect(result).toEqual([
      {
        id: 'tenant-a',
        name: 'Tenant A',
        subdomain: 'tenant-a',
        status: 'active',
        dbMode: 'internal',
        operationalDbName: 'tenant_a',
        operationalDbHost: 'postgres',
        backendUrl: 'http://backend-tenant-a:4001',
        notes: null,
        archivedAt: null,
        createdAt: '2026-06-09T00:00:00.000Z',
        updatedAt: '2026-06-09T00:00:00.000Z',
        runtime: {
          frontendPublicUrl: 'https://tenant-a.agora.app',
          websocketPublicUrl: 'https://tenant-a.agora.app/socket.io',
          waPublicUrl: 'https://tenant-a.agora.app/wa',
        },
      },
    ]);
  });

  it('crea tenant y runtime', async () => {
    repo.findById.mockResolvedValue({
      ...TENANT_A_ROW,
      id: 'tenant-b',
      name: 'Tenant B',
      subdomain: 'tenant-b',
      operational_db_name: 'tenant_tenant_b',
      backend_url: 'https://api.example.com',
      notes: 'vip',
      websocket_public_url: null,
      wa_public_url: null,
    });
    provisioning.provisionTenantDatabase.mockResolvedValue({
      host: 'postgres',
      port: 5432,
      username: 'admin',
    });

    const result = await service.create({
      id: 'tenant-b',
      name: 'Tenant B',
      subdomain: 'tenant-b',
      dbMode: 'internal',
      backendUrl: 'https://api.example.com',
      notes: 'vip',
      frontendPublicUrl: 'https://tenant-b.agora.app',
    });

    expect(result.id).toBe('tenant-b');
    expect(repo.findByIdOrSubdomain).toHaveBeenCalledWith(
      'tenant-b',
      'tenant-b',
    );
    expect(repo.insertTenant).toHaveBeenCalledTimes(1);
    expect(repo.upsertRuntime).toHaveBeenCalledTimes(1);
    expect(provisioning.provisionTenantDatabase).toHaveBeenCalledWith({
      tenantId: 'tenant-b',
      databaseName: 'tenant_tenant_b',
    });
    expect(runtimeAdmin.syncTenantBackendRoute).toHaveBeenCalledWith(
      'tenant-b',
      'https://api.example.com',
    );
  });

  it('lanza conflict si PG devuelve unique violation', async () => {
    repo.insertTenant.mockRejectedValue({ code: '23505' });
    provisioning.provisionTenantDatabase.mockResolvedValue({
      host: 'postgres',
      port: 5432,
      username: 'admin',
    });

    await expect(
      service.create({
        id: 'tenant-a',
        name: 'Tenant A',
        subdomain: 'tenant-a',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('registra tenant externo sin provisión de BD', async () => {
    repo.findById.mockResolvedValue({
      ...TENANT_A_ROW,
      id: 'tenant-x',
      name: 'Tenant X',
      subdomain: 'tenant-x',
      db_mode: 'external',
      operational_db_name: 'tenant_x',
      operational_db_host: 'db.example.com',
      backend_url: 'https://api.example.com',
      notes: null,
      frontend_public_url: null,
      websocket_public_url: null,
      wa_public_url: null,
    });

    const result = await service.registerExternal({
      id: 'tenant-x',
      name: 'Tenant X',
      subdomain: 'tenant-x',
      operationalDbName: 'tenant_x',
      operationalDbHost: 'db.example.com',
      backendUrl: 'https://api.example.com',
    });

    expect(result.dbMode).toBe('external');
    expect(provisioning.provisionTenantDatabase).not.toHaveBeenCalled();
  });

  it('suspende tenant existente', async () => {
    repo.updateStatus.mockResolvedValue({ id: 'tenant-a' });
    repo.findById.mockResolvedValue({ ...TENANT_A_ROW, status: 'suspended' });

    const result = await service.suspend('tenant-a');

    expect(result.status).toBe('suspended');
    expect(repo.updateStatus).toHaveBeenCalledWith('tenant-a', 'suspended');
  });

  it('lanza not found al consultar tenant inexistente', async () => {
    repo.findById.mockResolvedValue(undefined);

    await expect(service.getById('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('reemplaza telefonos normalizando y deduplicando', async () => {
    repo.findById.mockResolvedValue({ id: 'tenant-a' });
    repo.findPhones.mockResolvedValue([
      {
        tenant_id: 'tenant-a',
        phone_e164: '56911111111',
        label: 'Principal',
        session_id: 'tenant-a-main',
        created_at: '2026-06-10T00:00:00.000Z',
        updated_at: '2026-06-10T00:00:00.000Z',
      },
    ]);

    const result = await service.replacePhones('tenant-a', [
      {
        phone: '+56 9 1111 1111',
        label: 'Principal',
        sessionId: 'tenant-a-main',
      },
      { phone: '56911111111', label: 'Duplicado', sessionId: 'tenant-a-main' },
    ]);

    expect(result.total).toBe(1);
    expect(result.items[0].phone).toBe('56911111111');
    expect(repo.deleteAllPhones).toHaveBeenCalledWith('tenant-a');
    // el Map dedupe deja 1 sola entrada; solo debe correr 1 ciclo release+upsert
    expect(repo.releasePhoneSession).toHaveBeenCalledTimes(1);
    expect(repo.upsertPhone).toHaveBeenCalledTimes(1);
  });

  it('crea session y vincula telefono si viene informado', async () => {
    repo.findById.mockResolvedValue(TENANT_A_ROW);
    repo.findPhones.mockResolvedValue([
      {
        tenant_id: 'tenant-a',
        phone_e164: '56911111111',
        label: 'Principal',
        session_id: 'tenant-a-main',
        created_at: '2026-06-10T00:00:00.000Z',
        updated_at: '2026-06-10T00:00:00.000Z',
      },
    ]);
    runtimeAdmin.createTenantSession.mockResolvedValue({
      sessionId: 'tenant-a-main',
      tenantId: 'tenant-a',
    });

    const result = await service.createSession('tenant-a', {
      sessionId: 'tenant-a-main',
      phone: '56911111111',
      label: 'Principal',
    });

    expect(runtimeAdmin.createTenantSession).toHaveBeenCalled();
    expect(repo.upsertWaSession).toHaveBeenCalledTimes(1);
    expect(repo.releasePhoneSession).toHaveBeenCalledTimes(1);
    expect(repo.upsertPhone).toHaveBeenCalledTimes(1);
    expect(result.phones.total).toBe(1);
  });

  it('elimina una sesión secundaria en runtime y persistencia', async () => {
    repo.findById.mockResolvedValue(TENANT_A_ROW);
    repo.findPersistedSessions.mockResolvedValue([
      {
        tenant_id: 'tenant-a',
        session_id: 'tenant-a-secondary',
        auth_folder: 'auth-sessions/tenant-a-secondary',
        backend_url: 'http://backend-tenant-a:4001',
        started: false,
        phase: 'PAIRING',
        is_default: false,
        health: null,
        created_at: '2026-06-10T00:00:00.000Z',
        updated_at: '2026-06-10T00:00:00.000Z',
      },
    ]);
    runtimeAdmin.getTenantStatus.mockResolvedValue({
      backend: { configured: true, apiOk: true, dbOk: true },
      waBackend: { configured: true, sessions: [] },
    });

    const result = await service.deleteSession(
      'tenant-a',
      'tenant-a-secondary',
    );

    expect(runtimeAdmin.deleteTenantSession).toHaveBeenCalledWith(
      'tenant-a-secondary',
    );
    expect(repo.clearPhoneSession).toHaveBeenCalledWith(
      'tenant-a',
      'tenant-a-secondary',
    );
    expect(repo.deletePersistedSession).toHaveBeenCalledWith(
      'tenant-a',
      'tenant-a-secondary',
    );
    expect(result.deleted).toBe(true);
  });
});
