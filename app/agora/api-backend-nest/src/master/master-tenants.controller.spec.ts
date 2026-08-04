import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';
import { PERMISSION_KEY } from '../accesos/decorators/permission.decorator';
import { MasterTenantsController } from './master-tenants.controller';

describe('MasterTenantsController (seguridad)', () => {
  it('protege todo el controller con auth + permisos de master (no rol literal)', () => {
    const guards = Reflect.getMetadata('__guards__', MasterTenantsController);

    expect(guards).toBeDefined();
    expect(guards).toContain(MasterPanelJwtAuthGuard);
    expect(guards).toContain(RequirePermissionGuard);
  });

  it.each([
    ['list', 'editar_configuracion'],
    ['create', 'editar_configuracion'],
    ['status', 'editar_configuracion'],
    ['suspend', 'editar_configuracion'],
    ['listUsuarios', 'gestionar_usuarios'],
    ['preregistrarUsuario', 'gestionar_usuarios'],
    ['createSession', 'control_bot'],
    ['restartSession', 'control_bot'],
    ['logoutSession', 'control_bot'],
    ['deleteSession', 'control_bot'],
  ])('%s requiere el permiso %s', (method, expected) => {
    const permission = Reflect.getMetadata(
      PERMISSION_KEY,
      MasterTenantsController.prototype[
        method as keyof MasterTenantsController
      ],
    );
    expect(permission).toContain(expected);
  });

  it('sessions (lectura) acepta vista_bot o control_bot', () => {
    const permission = Reflect.getMetadata(
      PERMISSION_KEY,
      MasterTenantsController.prototype.sessions,
    );
    expect(permission).toEqual(
      expect.arrayContaining(['vista_bot', 'control_bot']),
    );
  });
});
