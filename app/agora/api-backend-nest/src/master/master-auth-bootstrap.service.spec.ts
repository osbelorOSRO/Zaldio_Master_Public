import { ConfigService } from '@nestjs/config';
import { MasterAuthBootstrapService } from './master-auth-bootstrap.service';

jest.mock('bcryptjs', () => ({
  __esModule: true,
  default: { hash: jest.fn() },
  hash: jest.fn(),
}));

jest.mock('../accesos/shared/token-utils', () => ({
  generarTokenUnico: jest.fn().mockResolvedValue({ plain: 'AUTO-TOKEN' }),
  expiracionEn: jest.fn(() => new Date('2030-01-02T00:00:00.000Z')),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

describe('MasterAuthBootstrapService', () => {
  const repo = {
    findPermissionIdByName: jest.fn(),
    insertPermission: jest.fn(),
    findRoleIdByName: jest.fn(),
    insertRole: jest.fn(),
    upsertRolePermission: jest.fn(),
    deleteRolePermissionsByRole: jest.fn(),
    findRolesNotIn: jest.fn(),
    countUsersByRole: jest.fn(),
    deleteRole: jest.fn(),
    deleteOrphanPermissions: jest.fn(),
    findUserByUsername: jest.fn(),
    insertSuperadminUser: jest.fn(),
    reinviteUser: jest.fn(),
    markUserProtected: jest.fn(),
  };
  const config = {
    get: jest.fn(),
  };
  const vault = {
    writeSecret: jest.fn(),
  };

  let service: MasterAuthBootstrapService;

  beforeEach(() => {
    jest.clearAllMocks();
    bcrypt.default.hash.mockResolvedValue('hash-1');
    repo.findPermissionIdByName.mockResolvedValue(undefined);
    repo.insertPermission.mockResolvedValue(100);
    repo.findRoleIdByName.mockImplementation(async (name: string) =>
      name === 'superadmin' ? 1 : name === 'operador' ? 2 : undefined,
    );
    repo.insertRole.mockResolvedValue(99);
    repo.findRolesNotIn.mockResolvedValue([]);
    repo.countUsersByRole.mockResolvedValue(0);
    repo.findUserByUsername.mockResolvedValue(null);
    config.get.mockImplementation((key: string) =>
      key === 'MASTER_SUPERADMIN_INVITATION_TOKEN' ? undefined : undefined,
    );
    service = new MasterAuthBootstrapService(
      repo as any,
      config as unknown as ConfigService,
      vault as any,
    );
  });

  it('onModuleInit preregistra superadmin y escribe token en Vault cuando es autogenerado', async () => {
    await service.onModuleInit();

    expect(repo.insertSuperadminUser).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'zld_obel',
        roleId: 1,
        invitationHash: 'hash-1',
      }),
    );
    expect(vault.writeSecret).toHaveBeenCalledWith(
      'secret/data/master/bootstrap/superadmin-invitation',
      expect.objectContaining({
        token: 'AUTO-TOKEN',
        expiresAt: '2030-01-02T00:00:00.000Z',
      }),
    );
  });

  it('onModuleInit protege usuario existente con password y no escribe token', async () => {
    repo.findUserByUsername.mockResolvedValue({ id: 7, password: 'set' });

    await service.onModuleInit();

    expect(repo.markUserProtected).toHaveBeenCalledWith({ id: 7, roleId: 1 });
    expect(vault.writeSecret).not.toHaveBeenCalled();
    expect(repo.insertSuperadminUser).not.toHaveBeenCalled();
  });

  it('onModuleInit reinvita usuario existente sin password', async () => {
    repo.findUserByUsername.mockResolvedValue({ id: 8, password: '' });

    await service.onModuleInit();

    expect(repo.reinviteUser).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 8,
        roleId: 1,
        invitationHash: 'hash-1',
      }),
    );
  });

  it('elimina roles obsoletos sin usuarios y no elimina los que estan en uso', async () => {
    repo.findRolesNotIn.mockResolvedValue([
      { id: 10, nombre: 'viejo-libre' },
      { id: 11, nombre: 'viejo-en-uso' },
    ]);
    repo.countUsersByRole.mockImplementation(async (id: number) =>
      id === 10 ? 0 : 2,
    );

    await service.onModuleInit();

    expect(repo.deleteRolePermissionsByRole).toHaveBeenCalledWith(10);
    expect(repo.deleteRole).toHaveBeenCalledWith(10);
    expect(repo.deleteRole).not.toHaveBeenCalledWith(11);
  });
});
