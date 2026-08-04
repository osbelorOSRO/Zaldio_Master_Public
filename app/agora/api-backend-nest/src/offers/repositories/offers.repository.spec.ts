import { OffersRepository } from './offers.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new OffersRepository(prisma),
    prisma: prisma as any,
  };
}

describe('OffersRepository', () => {
  it('insert aplica defaults booleanos y retorna la primera fila', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ codigo: 'P1' }]);

    const result = await repo.insert({
      codigo: 'P1',
      nombre: 'Plan 1',
    } as any);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)',
      ),
      'P1',
      'Plan 1',
      null,
      null,
      null,
      null,
      false,
      false,
      false,
      false,
      null,
      null,
      null,
      null,
      null,
      false,
      null,
      false,
    );
    expect(result).toEqual({ codigo: 'P1' });
  });

  it('updateFields devuelve undefined cuando no hay campos editables presentes', async () => {
    const { repo } = makeRepo();

    await expect(repo.updateFields('P1', {} as any)).resolves.toBeUndefined();
  });

  it('updateFields arma SQL dinamico solo con los campos presentes', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ codigo: 'P2' }]);

    await repo.updateFields('P2', {
      nombre: 'Nuevo',
      precio_normal: 12990,
      roaming: null,
      precio_unico: true,
    } as any);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'SET nombre = $1, precio_normal = $2, roaming = $3, precio_unico = $4',
      ),
      'Nuevo',
      12990,
      null,
      true,
      'P2',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE codigo = $5'),
      'Nuevo',
      12990,
      null,
      true,
      'P2',
    );
  });

  it('delete ejecuta borrado parametrizado por codigo', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.delete('P3');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM precios_planes WHERE codigo = $1'),
      'P3',
    );
  });
});
