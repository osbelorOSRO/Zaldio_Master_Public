import { ConfigService } from '@nestjs/config';
import { InternalServerErrorException } from '@nestjs/common';
import { MasterTenantProvisioningService } from './master-tenant-provisioning.service';

jest.mock('bcryptjs', () => ({
  __esModule: true,
  default: { hash: jest.fn() },
  hash: jest.fn(),
}));

jest.mock('node-vault', () =>
  jest.fn().mockImplementation(({ token }: { token?: string }) => {
    if (!token) {
      return {
        approleLogin: jest.fn().mockResolvedValue({
          auth: { client_token: 'vault-token' },
        }),
      };
    }
    return {
      write: jest.fn().mockResolvedValue(undefined),
    };
  }),
);

jest.mock('crypto', () => {
  const actual = jest.requireActual('crypto');
  return {
    ...actual,
    randomBytes: jest.fn(() =>
      Buffer.from('00112233445566778899aabbccddeeff', 'hex'),
    ),
    generateKeyPairSync: jest.fn(() => ({
      privateKey: 'PRIVATE-KEY',
      publicKey: 'PUBLIC-KEY',
    })),
  };
});

jest.mock('node:fs', () => ({
  __esModule: true,
  default: {
    promises: {
      access: jest.fn(),
      readdir: jest.fn(),
      readFile: jest.fn(),
    },
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const fs = require('node:fs').default;
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const Vault = require('node-vault');

describe('MasterTenantProvisioningService', () => {
  const gateway = {
    ensureDatabaseExists: jest.fn(),
    applyPendingMigrations: jest.fn(),
    seedSuperadminUser: jest.fn(),
  };

  const makeConfig = (overrides: Record<string, string | undefined> = {}) =>
    ({
      get: jest.fn((key: string) => {
        const values: Record<string, string | undefined> = {
          MASTER_DATABASE_MAINTENANCE_DB: 'postgres',
          MASTER_DATABASE_URL:
            'postgres://master_user:PASSWORD@dbhost:5432/masterdb',
          VAULT_ADDR: 'http://vault:8200',
          MASTER_VAULT_ROLE_ID: 'role-id',
          MASTER_VAULT_SECRET_ID: 'secret-id',
          ...overrides,
        };
        return values[key];
      }),
    }) as unknown as ConfigService;

  let service: MasterTenantProvisioningService;

  beforeEach(() => {
    jest.clearAllMocks();
    bcrypt.default.hash.mockResolvedValue('TOKEN-HASH');
    fs.promises.access.mockResolvedValue(undefined);
    fs.promises.readdir.mockResolvedValue([
      { isDirectory: () => true, name: '20260525000000_first' },
      { isDirectory: () => true, name: '20260526000000_second' },
    ]);
    fs.promises.readFile
      .mockResolvedValueOnce('SQL-1')
      .mockResolvedValueOnce('SQL-2');
    gateway.ensureDatabaseExists.mockResolvedValue({ alreadyExisted: false });
    gateway.applyPendingMigrations.mockResolvedValue(undefined);
    gateway.seedSuperadminUser.mockResolvedValue(undefined);
    service = new MasterTenantProvisioningService(makeConfig(), gateway as any);
  });

  it('provisionTenantDatabase crea/provisiona DB, migra, genera JWT keys y siembra admin', async () => {
    const result = await service.provisionTenantDatabase({
      tenantId: 'zaldio-demo',
      databaseName: 'tenant_demo',
    });

    expect(gateway.ensureDatabaseExists).toHaveBeenCalledWith(
      'postgres://master_user:PASSWORD@dbhost:5432/postgres',
      'tenant_demo',
    );
    expect(gateway.applyPendingMigrations).toHaveBeenCalledWith(
      'postgres://master_user:PASSWORD@dbhost:5432/tenant_demo',
      [
        { name: '20260525000000_first', sql: 'SQL-1' },
        { name: '20260526000000_second', sql: 'SQL-2' },
      ],
    );
    expect(gateway.seedSuperadminUser).toHaveBeenCalledWith(
      'postgres://master_user:PASSWORD@dbhost:5432/tenant_demo',
      expect.objectContaining({
        adminUsername: 'zld_admin',
        tokenHash: 'TOKEN-HASH',
        expiresAt: expect.any(Date),
      }),
    );
    expect(Vault).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      host: 'dbhost',
      port: 5432,
      username: 'master_user',
      adminUsername: 'zld_admin',
      invitationToken: '00112233445566778899aabbccddeeff',
    });
  });

  it('omite generacion de JWT keys si faltan credenciales de Vault', async () => {
    service = new MasterTenantProvisioningService(
      makeConfig({
        MASTER_VAULT_ROLE_ID: '',
        MASTER_VAULT_SECRET_ID: '',
      }),
      gateway as any,
    );

    await service.provisionTenantDatabase({
      tenantId: 'zaldio-demo',
      databaseName: 'tenant_demo',
    });

    expect(Vault).not.toHaveBeenCalled();
    expect(gateway.seedSuperadminUser).toHaveBeenCalled();
  });

  it('envuelve error al crear/probar DB', async () => {
    gateway.ensureDatabaseExists.mockRejectedValue(
      new Error('db create failed'),
    );

    await expect(
      service.provisionTenantDatabase({
        tenantId: 'zaldio-demo',
        databaseName: 'tenant_demo',
      }),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it('envuelve error al aplicar migraciones', async () => {
    gateway.applyPendingMigrations.mockRejectedValue(
      new Error('migrations failed'),
    );

    await expect(
      service.provisionTenantDatabase({
        tenantId: 'zaldio-demo',
        databaseName: 'tenant_demo',
      }),
    ).rejects.toThrow('No se pudo aplicar esquema');
  });

  it('rechaza nombre de BD invalido', async () => {
    await expect(
      service.provisionTenantDatabase({
        tenantId: 'zaldio-demo',
        databaseName: 'tenant-demo;drop',
      }),
    ).rejects.toThrow('Nombre de BD invalido');
  });

  it('rechaza si falta MASTER_DATABASE_URL', async () => {
    service = new MasterTenantProvisioningService(
      makeConfig({ MASTER_DATABASE_URL: '' }),
      gateway as any,
    );

    await expect(
      service.provisionTenantDatabase({
        tenantId: 'zaldio-demo',
        databaseName: 'tenant_demo',
      }),
    ).rejects.toThrow('MASTER_DATABASE_URL no configurado');
  });

  it('falla si no existe directorio prisma/migrations', async () => {
    fs.promises.access.mockRejectedValue(new Error('missing'));

    await expect(
      service.provisionTenantDatabase({
        tenantId: 'zaldio-demo',
        databaseName: 'tenant_demo',
      }),
    ).rejects.toThrow('No existe directorio prisma/migrations');
  });
});
