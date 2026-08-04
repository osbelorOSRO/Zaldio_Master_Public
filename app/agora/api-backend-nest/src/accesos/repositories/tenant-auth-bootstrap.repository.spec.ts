import { TenantAuthBootstrapRepository } from './tenant-auth-bootstrap.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    permiso: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    rol: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    rol_permiso: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    usuarios: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new TenantAuthBootstrapRepository(prisma),
    prisma: prisma as any,
  };
}

describe('TenantAuthBootstrapRepository', () => {
  it('findRolePermissionsByNames filtra por rol_id y nombres con in[]', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol_permiso.findMany.mockResolvedValue([]);

    await repo.findRolePermissionsByNames(7, ['a', 'b']);

    expect(prisma.rol_permiso.findMany).toHaveBeenCalledWith({
      where: {
        rol_id: 7,
        permiso: { nombre: { in: ['a', 'b'] } },
      },
      select: {
        permiso_id: true,
        permiso: { select: { nombre: true } },
      },
    });
  });

  it('deleteRolePermissions borra solo los permisoIds indicados del rol', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol_permiso.deleteMany.mockResolvedValue({ count: 2 });

    await repo.deleteRolePermissions(9, [1, 5]);

    expect(prisma.rol_permiso.deleteMany).toHaveBeenCalledWith({
      where: {
        rol_id: 9,
        permiso_id: { in: [1, 5] },
      },
    });
  });

  it('createSuperadminUsuario crea usuario protegido con defaults operativos', async () => {
    const { repo, prisma } = makeRepo();
    prisma.usuarios.create.mockResolvedValue({ id: 1 });
    const expiresAt = new Date('2026-07-20T00:00:00.000Z');

    await repo.createSuperadminUsuario({
      username: 'root',
      roleId: 3,
      invitationHash: 'hash-1',
      invitationExpiresAt: expiresAt,
    });

    expect(prisma.usuarios.create).toHaveBeenCalledWith({
      data: {
        username: 'root',
        password: '',
        token_2fa: '',
        rol_id: 3,
        nombre: '',
        apellido: '',
        run: '',
        telefono: '',
        email: '',
        invitation_token: 'hash-1',
        invitation_expires_at: expiresAt,
        invitation_attempts: 0,
        login_attempts: 0,
        bloqueado: false,
        cancelado: false,
        protegido: true,
        creado_en: expect.any(Date),
        actualizado_en: expect.any(Date),
      },
    });
  });

  it('reinviteSuperadminUsuario reactiva usuario y resetea bloqueos/intentos', async () => {
    const { repo, prisma } = makeRepo();
    prisma.usuarios.update.mockResolvedValue({ id: 4 });
    const expiresAt = new Date('2026-07-21T00:00:00.000Z');

    await repo.reinviteSuperadminUsuario(4, {
      roleId: 8,
      invitationHash: 'hash-2',
      invitationExpiresAt: expiresAt,
    });

    expect(prisma.usuarios.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: {
        rol_id: 8,
        invitation_token: 'hash-2',
        invitation_expires_at: expiresAt,
        invitation_attempts: 0,
        login_attempts: 0,
        bloqueado: false,
        bloqueado_en: null,
        cancelado: false,
        protegido: true,
        actualizado_en: expect.any(Date),
      },
    });
  });
});
