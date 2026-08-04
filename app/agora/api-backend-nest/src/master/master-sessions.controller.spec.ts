import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ConfigService } from '@nestjs/config';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { MasterSessionsController } from './master-sessions.controller';
import { PERMISSION_KEY } from '../accesos/decorators/permission.decorator';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';

describe('MasterSessionsController', () => {
  const service = {
    me: jest.fn(),
    registrarSesion: jest.fn(),
    listarTodasSesionesActivas: jest.fn(),
    cerrarSesionAdmin: jest.fn(),
  };
  const config = {
    get: jest.fn(),
  };

  const controller = new MasterSessionsController(
    service as any,
    config as unknown as ConfigService,
  );
  const req = {
    userPayload: { id: 12 },
    ip: '127.0.0.1',
    headers: { 'user-agent': 'jest-test' },
  } as any;

  beforeEach(() => jest.clearAllMocks());

  it('declara auth guard a nivel controller', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, MasterSessionsController),
    ).toEqual([MasterPanelJwtAuthGuard]);
  });

  it('me delega el id autenticado', async () => {
    service.me.mockResolvedValue({ id: 12, username: 'obeltran' });

    await expect(controller.me(req)).resolves.toEqual({
      id: 12,
      username: 'obeltran',
    });
    expect(service.me).toHaveBeenCalledWith(12);
  });

  it('registrarSesion delega id, ip y user-agent', async () => {
    service.registrarSesion.mockResolvedValue({ sessionId: 'sess-1' });

    await expect(controller.registrarSesion(req)).resolves.toEqual({
      sessionId: 'sess-1',
    });
    expect(service.registrarSesion).toHaveBeenCalledWith(
      12,
      '127.0.0.1',
      'jest-test',
    );
  });

  it('listarTodasSesionesActivas declara guard y permiso de gestionar_usuarios', () => {
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        MasterSessionsController.prototype.listarTodasSesionesActivas,
      ),
    ).toEqual([RequirePermissionGuard]);
    expect(
      Reflect.getMetadata(
        PERMISSION_KEY,
        MasterSessionsController.prototype.listarTodasSesionesActivas,
      ),
    ).toEqual(['gestionar_usuarios']);
  });

  it('cerrarSesionAdmin delega el id al service', async () => {
    service.cerrarSesionAdmin.mockResolvedValue({ message: 'ok' });

    await expect(controller.cerrarSesionAdmin(5)).resolves.toEqual({
      message: 'ok',
    });
    expect(service.cerrarSesionAdmin).toHaveBeenCalledWith(5);
  });
});
