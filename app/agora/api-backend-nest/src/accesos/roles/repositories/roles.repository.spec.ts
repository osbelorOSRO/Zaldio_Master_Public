import { ROL_INCLUDE, RolesRepository } from './roles.repository';
import { PrismaService } from '../../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    rol: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    rol_permiso: {
      deleteMany: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new RolesRepository(prisma),
    prisma: prisma as any,
  };
}

describe('RolesRepository', () => {
  it('findAll usa include completo del rol', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol.findMany.mockResolvedValue([]);

    await repo.findAll();

    expect(prisma.rol.findMany).toHaveBeenCalledWith({
      include: ROL_INCLUDE,
    });
  });

  it('create conecta cada permiso y replica actorId en creado/actualizado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol.create.mockResolvedValue({ id: 1 });

    await repo.create('Admin', [1, 2, 5], 9);

    expect(prisma.rol.create).toHaveBeenCalledWith({
      data: {
        nombre: 'Admin',
        creado_por_id: 9,
        actualizado_por_id: 9,
        rol_permiso: {
          create: [
            { permiso: { connect: { id: 1 } } },
            { permiso: { connect: { id: 2 } } },
            { permiso: { connect: { id: 5 } } },
          ],
        },
      },
      include: ROL_INCLUDE,
    });
  });

  it('update usa solo actualizado_por_id y recrea la lista de permisos', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol.update.mockResolvedValue({ id: 2 });

    await repo.update(2, 'Supervisor', [7], 4);

    expect(prisma.rol.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: {
        nombre: 'Supervisor',
        actualizado_por_id: 4,
        rol_permiso: {
          create: [{ permiso: { connect: { id: 7 } } }],
        },
      },
      include: ROL_INCLUDE,
    });
  });

  it('deleteRolPermisos borra por rol_id', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol_permiso.deleteMany.mockResolvedValue({ count: 3 });

    await repo.deleteRolPermisos(11);

    expect(prisma.rol_permiso.deleteMany).toHaveBeenCalledWith({
      where: { rol_id: 11 },
    });
  });
});
