import { INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MasterAuthBootstrapService } from '../src/master/master-auth-bootstrap.service';
import { MasterAuthBootstrapRepository } from '../src/master/repositories/master-auth-bootstrap.repository';
import { MasterVaultService } from '../src/master/master-vault.service';
import { TenantAuthBootstrapService } from '../src/accesos/tenant-auth-bootstrap.service';
import { TenantAuthBootstrapRepository } from '../src/accesos/repositories/tenant-auth-bootstrap.repository';
import {
  IVaultGateway,
  VAULT_GATEWAY,
} from '../src/auth/interfaces/vault-gateway.interface';

jest.mock('bcryptjs', () => ({
  __esModule: true,
  default: { hash: jest.fn().mockResolvedValue('hash-1') },
  hash: jest.fn().mockResolvedValue('hash-1'),
}));

jest.mock('../src/accesos/shared/token-utils', () => ({
  generarTokenUnico: jest.fn().mockResolvedValue({ plain: 'AUTO-TOKEN' }),
  expiracionEn: jest.fn(() => new Date('2030-01-02T00:00:00.000Z')),
}));

@Module({})
class EmptyModule {}

describe('Bootstrap auth (integrated e2e)', () => {
  let app: INestApplication | null = null;

  afterEach(async () => {
    await app?.close();
    app = null;
  });

  it('master app.init dispara el bootstrap y escribe token en Vault', async () => {
    const repo = {
      findPermissionIdByName: jest.fn().mockResolvedValue(undefined),
      insertPermission: jest.fn().mockResolvedValue(100),
      findRoleIdByName: jest
        .fn()
        .mockImplementation(async (name: string) =>
          name === 'superadmin' ? 1 : name === 'operador' ? 2 : undefined,
        ),
      insertRole: jest.fn().mockResolvedValue(99),
      upsertRolePermission: jest.fn(),
      deleteRolePermissionsByRole: jest.fn(),
      findRolesNotIn: jest.fn().mockResolvedValue([]),
      countUsersByRole: jest.fn().mockResolvedValue(0),
      deleteRole: jest.fn(),
      deleteOrphanPermissions: jest.fn(),
      findUserByUsername: jest.fn().mockResolvedValue(null),
      insertSuperadminUser: jest.fn(),
      reinviteUser: jest.fn(),
      markUserProtected: jest.fn(),
    };
    const vault = { writeSecret: jest.fn() };
    const config = { get: jest.fn().mockReturnValue(undefined) };

    const moduleRef = await Test.createTestingModule({
      imports: [EmptyModule],
      providers: [
        MasterAuthBootstrapService,
        { provide: MasterAuthBootstrapRepository, useValue: repo },
        { provide: MasterVaultService, useValue: vault },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    expect(repo.insertSuperadminUser).toHaveBeenCalled();
    expect(vault.writeSecret).toHaveBeenCalledWith(
      'secret/data/master/bootstrap/superadmin-invitation',
      expect.objectContaining({ token: 'AUTO-TOKEN' }),
    );
  });

  it('tenant app.init dispara el bootstrap y escribe token en Vault', async () => {
    const repo = {
      findPermisoIdByNombre: jest.fn().mockResolvedValue(null),
      createPermiso: jest.fn().mockResolvedValue({ id: 100 }),
      findRolIdByNombre: jest.fn().mockResolvedValue(null),
      createRol: jest.fn().mockImplementation(async (nombre: string) => ({
        id: nombre === 'superadmin' ? 1 : 2,
      })),
      findRolPermiso: jest.fn().mockResolvedValue(null),
      createRolPermiso: jest.fn(),
      findRolePermissionsByNames: jest.fn().mockResolvedValue([]),
      deleteRolePermissions: jest.fn(),
      findAnySuperadmin: jest.fn().mockResolvedValue(null),
      findUsuarioBootstrapFields: jest.fn().mockResolvedValue(null),
      createSuperadminUsuario: jest.fn(),
      reinviteSuperadminUsuario: jest.fn(),
      reaffirmSuperadminUsuario: jest.fn(),
    };
    const vault: IVaultGateway = {
      getSecretField: jest.fn(),
      getSecretKey: jest.fn(),
      writeSecret: jest.fn(),
    };
    const config = { get: jest.fn().mockReturnValue(undefined) };

    const moduleRef = await Test.createTestingModule({
      imports: [EmptyModule],
      providers: [
        TenantAuthBootstrapService,
        { provide: TenantAuthBootstrapRepository, useValue: repo },
        { provide: VAULT_GATEWAY, useValue: vault },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    expect(repo.createSuperadminUsuario).toHaveBeenCalled();
    expect(vault.writeSecret).toHaveBeenCalledWith(
      'secret/data/bootstrap/superadmin-invitation',
      expect.objectContaining({ token: 'AUTO-TOKEN' }),
    );
  });
});
