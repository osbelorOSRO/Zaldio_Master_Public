import {
  MASTER_ROL_INCLUDE,
  MasterRolesRepository,
} from './master-roles.repository';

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
  } as any;

  return {
    repo: new MasterRolesRepository(prisma),
    prisma,
  };
}

describe('MasterRolesRepository', () => {
  it('findAll usa include master del rol', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol.findMany.mockResolvedValue([]);

    await repo.findAll();

    expect(prisma.rol.findMany).toHaveBeenCalledWith({
      include: MASTER_ROL_INCLUDE,
    });
  });

  it('create conecta permisos y replica actorId en creado/actualizado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol.create.mockResolvedValue({ id: 1 });

    await repo.create('Admin', [2, 4], 8);

    expect(prisma.rol.create).toHaveBeenCalledWith({
      data: {
        nombre: 'Admin',
        creado_por_id: 8,
        actualizado_por_id: 8,
        rol_permiso: {
          create: [
            { permiso: { connect: { id: 2 } } },
            { permiso: { connect: { id: 4 } } },
          ],
        },
      },
      include: MASTER_ROL_INCLUDE,
    });
  });

  it('update recrea permisos y usa solo actualizado_por_id', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol.update.mockResolvedValue({ id: 3 });

    await repo.update(3, 'Operador', [9], 10);

    expect(prisma.rol.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: {
        nombre: 'Operador',
        actualizado_por_id: 10,
        rol_permiso: {
          create: [{ permiso: { connect: { id: 9 } } }],
        },
      },
      include: MASTER_ROL_INCLUDE,
    });
  });

  it('deleteRolPermisos borra por rol_id en master', async () => {
    const { repo, prisma } = makeRepo();
    prisma.rol_permiso.deleteMany.mockResolvedValue({ count: 1 });

    await repo.deleteRolPermisos(12);

    expect(prisma.rol_permiso.deleteMany).toHaveBeenCalledWith({
      where: { rol_id: 12 },
    });
  });
});
