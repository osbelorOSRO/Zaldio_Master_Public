import { GUARDS_METADATA } from '@nestjs/common/constants';
import { BaileysInternalTokenGuard } from '../../shared/guards';
import { InternalMasterUsersController } from './internal-master-users.controller';

describe('InternalMasterUsersController', () => {
  const service = {
    obtenerUsuarios: jest.fn(),
    preregistrarUsuario: jest.fn(),
    actualizarUsuario: jest.fn(),
    adminResetPassword: jest.fn(),
  };

  const controller = new InternalMasterUsersController(service as any);

  beforeEach(() => jest.clearAllMocks());

  it('declara BaileysInternalTokenGuard a nivel controller', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, InternalMasterUsersController),
    ).toEqual([BaileysInternalTokenGuard]);
  });

  it('list delega al service', async () => {
    service.obtenerUsuarios.mockResolvedValue([{ id: 1 }]);

    await expect(controller.list()).resolves.toEqual([{ id: 1 }]);
    expect(service.obtenerUsuarios).toHaveBeenCalledTimes(1);
  });

  it('preregistrar delega username, rolId y actor null', async () => {
    service.preregistrarUsuario.mockResolvedValue({ invitationToken: 'abc' });

    await expect(
      controller.preregistrar({ username: 'nuevo', rolId: 4 } as any),
    ).resolves.toEqual({ invitationToken: 'abc' });

    expect(service.preregistrarUsuario).toHaveBeenCalledWith('nuevo', 4, null);
  });

  it('actualizar delega id, body y actor null', async () => {
    service.actualizarUsuario.mockResolvedValue({ id: 8 });

    await expect(
      controller.actualizar(8, { nombre: 'Test' } as any),
    ).resolves.toEqual({ id: 8 });

    expect(service.actualizarUsuario).toHaveBeenCalledWith(
      8,
      { nombre: 'Test' },
      null,
    );
  });

  it('resetPassword fuerza modo interno', async () => {
    service.adminResetPassword.mockResolvedValue({ ok: true });

    await expect(controller.resetPassword(11)).resolves.toEqual({ ok: true });
    expect(service.adminResetPassword).toHaveBeenCalledWith(
      11,
      undefined,
      true,
    );
  });
});
