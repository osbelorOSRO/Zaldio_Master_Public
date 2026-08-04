import { GUARDS_METADATA } from '@nestjs/common/constants';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { MasterUsersController } from './master-users.controller';
import { PERMISSION_KEY } from '../accesos/decorators/permission.decorator';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';

describe('MasterUsersController', () => {
  const service = {
    preregistrarUsuario: jest.fn(),
    obtenerUsuarios: jest.fn(),
    actualizarUsuario: jest.fn(),
  };

  const controller = new MasterUsersController(service as any);
  const req = { userPayload: { id: 12 } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('declara guards y permiso de gestionar_usuarios a nivel controller', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, MasterUsersController)).toEqual(
      [MasterPanelJwtAuthGuard, RequirePermissionGuard],
    );
    expect(Reflect.getMetadata(PERMISSION_KEY, MasterUsersController)).toEqual([
      'gestionar_usuarios',
    ]);
  });

  it('preregistrarUsuario delega username, rolId y actor autenticado', async () => {
    service.preregistrarUsuario.mockResolvedValue({ invitationToken: 'abc' });

    await expect(
      controller.preregistrarUsuario(
        { username: 'newuser', rolId: 4 } as any,
        req,
      ),
    ).resolves.toEqual({ invitationToken: 'abc' });

    expect(service.preregistrarUsuario).toHaveBeenCalledWith('newuser', 4, 12);
  });

  it('obtenerUsuarios delega al service', async () => {
    service.obtenerUsuarios.mockResolvedValue([{ id: 19 }]);

    await expect(controller.obtenerUsuarios()).resolves.toEqual([{ id: 19 }]);
    expect(service.obtenerUsuarios).toHaveBeenCalledTimes(1);
  });

  it('actualizarUsuario delega id, body y actor autenticado', async () => {
    service.actualizarUsuario.mockResolvedValue({ id: 19 });

    await expect(
      controller.actualizarUsuario(19, { nombre: 'Felipe' } as any, req),
    ).resolves.toEqual({ id: 19 });

    expect(service.actualizarUsuario).toHaveBeenCalledWith(
      19,
      { nombre: 'Felipe' },
      12,
    );
  });
});
