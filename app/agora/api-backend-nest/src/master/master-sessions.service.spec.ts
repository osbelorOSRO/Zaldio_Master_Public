import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MasterSessionsService } from './master-sessions.service';

describe('MasterSessionsService', () => {
  const repo = {
    findUsuarioConRolPermisos: jest.fn(),
    createSesion: jest.fn(),
    actualizarUltimaInteraccion: jest.fn(),
    findSesionesActivas: jest.fn(),
    findJtisActivos: jest.fn(),
    desactivarSesionesDeUsuario: jest.fn(),
    findSesionesActivasDesde: jest.fn(),
    findSesionesConUsuariosDisponibles: jest.fn(),
    updateSesionActivo: jest.fn(),
    desactivarSesionesExpiradas: jest.fn(),
  };
  const denylist = {
    revoke: jest.fn(),
  };

  let service: MasterSessionsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MasterSessionsService(repo as any, denylist as any);
  });

  it('me lanza NotFoundException si el usuario no existe', async () => {
    repo.findUsuarioConRolPermisos.mockResolvedValue(null);
    await expect(service.me(99)).rejects.toThrow(NotFoundException);
  });

  it('me devuelve perfil, permisos y features', async () => {
    repo.findUsuarioConRolPermisos.mockResolvedValue({
      id: 1,
      username: 'obeltran',
      nombre: 'Osbel',
      apellido: 'Beltran',
      email: 'o@test.com',
      telefono: '999',
      rol: {
        nombre: 'superadmin',
        rol_permiso: [{ permiso: { nombre: 'gestionar_usuarios' } }],
      },
    });

    const result = await service.me(1);

    expect(result.username).toBe('obeltran');
    expect(result.rol).toBe('superadmin');
    expect(result.permisos).toEqual(['gestionar_usuarios']);
    expect(result.features.superadmin).toBe(true);
  });

  it('logout revoca jtIs activos y desactiva sesiones', async () => {
    repo.actualizarUltimaInteraccion.mockResolvedValue(undefined);
    repo.findJtisActivos.mockResolvedValue([
      { jti: 'j1', jwt_expires_at: new Date('2030-01-01T00:00:00.000Z') },
      { jti: null, jwt_expires_at: null },
    ]);
    repo.desactivarSesionesDeUsuario.mockResolvedValue({ count: 1 });

    await expect(service.logout(7)).resolves.toEqual({
      message: 'Sesión cerrada',
    });

    expect(denylist.revoke).toHaveBeenCalledWith(
      'j1',
      new Date('2030-01-01T00:00:00.000Z'),
    );
    expect(repo.desactivarSesionesDeUsuario).toHaveBeenCalledWith(7);
  });

  it('cerrarSesionAdmin valida id y revoca la sesion cerrada', async () => {
    repo.updateSesionActivo.mockResolvedValue({
      id: 5,
      jti: 'j5',
      jwt_expires_at: new Date('2030-01-01T00:00:00.000Z'),
    });

    await expect(service.cerrarSesionAdmin(0)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.cerrarSesionAdmin(5)).resolves.toEqual({ ok: true });
    expect(repo.updateSesionActivo).toHaveBeenCalledWith(5, false);
    expect(denylist.revoke).toHaveBeenCalledWith(
      'j5',
      new Date('2030-01-01T00:00:00.000Z'),
    );
  });

  it('listarUsuariosDisponibles deduplica usuarios y filtra cancelados/bloqueados', async () => {
    repo.findSesionesConUsuariosDisponibles.mockResolvedValue([
      {
        usuarios: {
          id: 1,
          username: 'a',
          nombre: 'A',
          apellido: 'B',
          cancelado: false,
          bloqueado: false,
        },
      },
      {
        usuarios: {
          id: 1,
          username: 'a',
          nombre: 'A',
          apellido: 'B',
          cancelado: false,
          bloqueado: false,
        },
      },
      {
        usuarios: {
          id: 2,
          username: 'c',
          nombre: 'C',
          apellido: 'D',
          cancelado: true,
          bloqueado: false,
        },
      },
    ]);

    await expect(service.listarUsuariosDisponibles()).resolves.toEqual([
      { id: 1, username: 'a', nombre: 'A', apellido: 'B' },
    ]);
  });
});
