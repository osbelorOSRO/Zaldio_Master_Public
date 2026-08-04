import { ConfigService } from '@nestjs/config';
import { TenantAuthBootstrapService } from './tenant-auth-bootstrap.service';

jest.mock('bcryptjs', () => ({
  __esModule: true,
  default: { hash: jest.fn() },
  hash: jest.fn(),
}));

jest.mock('./shared/token-utils', () => ({
  generarTokenUnico: jest.fn().mockResolvedValue({ plain: 'AUTO-TOKEN' }),
  expiracionEn: jest.fn(() => new Date('2030-01-02T00:00:00.000Z')),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

describe('TenantAuthBootstrapService', () => {
  const repo = {
    findPermisoIdByNombre: jest.fn(),
    createPermiso: jest.fn(),
    findRolIdByNombre: jest.fn(),
    createRol: jest.fn(),
    findRolPermiso: jest.fn(),
    createRolPermiso: jest.fn(),
    findRolePermissionsByNames: jest.fn(),
    deleteRolePermissions: jest.fn(),
    findAnySuperadmin: jest.fn(),
    findUsuarioBootstrapFields: jest.fn(),
    createSuperadminUsuario: jest.fn(),
    reinviteSuperadminUsuario: jest.fn(),
    reaffirmSuperadminUsuario: jest.fn(),
  };
  const config = {
    get: jest.fn(),
  };
  const vault = {
    writeSecret: jest.fn(),
  };

  let service: TenantAuthBootstrapService;

  beforeEach(() => {
    jest.clearAllMocks();
    bcrypt.default.hash.mockResolvedValue('hash-1');
    repo.findPermisoIdByNombre.mockResolvedValue(null);
    repo.createPermiso.mockResolvedValue({ id: 100 });
    repo.findRolIdByNombre.mockResolvedValue(null);
    repo.createRol.mockImplementation(async (nombre: string) => ({
      id: nombre === 'superadmin' ? 1 : 2,
    }));
    repo.findRolPermiso.mockResolvedValue(null);
    repo.findRolePermissionsByNames.mockResolvedValue([]);
    repo.findAnySuperadmin.mockResolvedValue(null);
    repo.findUsuarioBootstrapFields.mockResolvedValue(null);
    config.get.mockImplementation((key: string) =>
      key === 'TENANT_SUPERADMIN_INVITATION_TOKEN' ? undefined : undefined,
    );
    service = new TenantAuthBootstrapService(
      repo as any,
      config as unknown as ConfigService,
      vault as any,
    );
  });

  it('onModuleInit crea superadmin tenant y escribe token autogenerado en Vault', async () => {
    await service.onModuleInit();

    expect(repo.createSuperadminUsuario).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'zld_obel',
        roleId: 1,
        invitationHash: 'hash-1',
      }),
    );
    expect(vault.writeSecret).toHaveBeenCalledWith(
      'secret/data/bootstrap/superadmin-invitation',
      expect.objectContaining({
        token: 'AUTO-TOKEN',
        expiresAt: '2030-01-02T00:00:00.000Z',
      }),
    );
  });

  it('si ya existe cualquier superadmin no crea otro ni escribe token', async () => {
    repo.findAnySuperadmin.mockResolvedValue({ id: 5, username: 'root' });

    await service.onModuleInit();

    expect(repo.createSuperadminUsuario).not.toHaveBeenCalled();
    expect(repo.reinviteSuperadminUsuario).not.toHaveBeenCalled();
    expect(vault.writeSecret).not.toHaveBeenCalled();
  });

  it('reinvita superadmin existente sin password', async () => {
    repo.findUsuarioBootstrapFields.mockResolvedValue({ id: 9, password: '' });

    await service.onModuleInit();

    expect(repo.reinviteSuperadminUsuario).toHaveBeenCalledWith(
      9,
      expect.objectContaining({
        roleId: 1,
        invitationHash: 'hash-1',
      }),
    );
  });

  it('elimina permisos stale gestionados del rol cuando sobran', async () => {
    repo.findRolePermissionsByNames.mockResolvedValue([
      { permiso_id: 12, permiso: { nombre: 'gestion_ventas' } },
    ]);

    await service.onModuleInit();

    expect(repo.deleteRolePermissions).toHaveBeenCalledWith(1, [12]);
  });
});
