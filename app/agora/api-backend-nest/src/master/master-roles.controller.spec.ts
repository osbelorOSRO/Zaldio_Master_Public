import { GUARDS_METADATA } from '@nestjs/common/constants';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { MasterRolesController } from './master-roles.controller';
import { PERMISSION_KEY } from '../accesos/decorators/permission.decorator';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';

describe('MasterRolesController', () => {
  const service = {
    obtenerRoles: jest.fn(),
    crearRol: jest.fn(),
    actualizarRol: jest.fn(),
  };

  const controller = new MasterRolesController(service as any);
  const req = { userPayload: { id: 12 } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('declara guards y permiso de editar_configuracion a nivel controller', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, MasterRolesController)).toEqual(
      [MasterPanelJwtAuthGuard, RequirePermissionGuard],
    );
    expect(Reflect.getMetadata(PERMISSION_KEY, MasterRolesController)).toEqual([
      'editar_configuracion',
    ]);
  });

  it('obtenerRoles delega al service', async () => {
    service.obtenerRoles.mockResolvedValue([{ id: 1, nombre: 'admin' }]);

    await expect(controller.obtenerRoles()).resolves.toEqual([
      { id: 1, nombre: 'admin' },
    ]);
    expect(service.obtenerRoles).toHaveBeenCalledTimes(1);
  });

  it('crearRol delega nombre, permisos y actor autenticado', async () => {
    service.crearRol.mockResolvedValue({ id: 5, nombre: 'supervisor' });

    await expect(
      controller.crearRol(
        { nombre: 'supervisor', permisos: [1, 2] } as any,
        req,
      ),
    ).resolves.toEqual({ id: 5, nombre: 'supervisor' });

    expect(service.crearRol).toHaveBeenCalledWith('supervisor', [1, 2], 12);
  });

  it('actualizarRol delega id, body y actor autenticado', async () => {
    service.actualizarRol.mockResolvedValue({ id: 5, nombre: 'v2' });

    await expect(
      controller.actualizarRol(5, { nombre: 'v2', permisos: [3] } as any, req),
    ).resolves.toEqual({ id: 5, nombre: 'v2' });

    expect(service.actualizarRol).toHaveBeenCalledWith(5, 'v2', [3], 12);
  });
});
