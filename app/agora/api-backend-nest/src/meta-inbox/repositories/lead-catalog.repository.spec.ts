import { ConflictException, NotFoundException } from '@nestjs/common';
import { LeadCatalogRepository } from './lead-catalog.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new LeadCatalogRepository(prisma),
    prisma: prisma as any,
  };
}

describe('LeadCatalogRepository', () => {
  it('listByCategory filtra activos y ordena por sort_order y label', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.listByCategory('loss_reason');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE category = $1 AND active = true'),
      'loss_reason',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY sort_order ASC, label ASC'),
      'loss_reason',
    );
  });

  it('listAll agrupa filas por category', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([
      { id: '1', category: 'a' },
      { id: '2', category: 'a' },
      { id: '3', category: 'b' },
    ]);

    const result = await repo.listAll();

    expect(result).toEqual({
      a: [
        { id: '1', category: 'a' },
        { id: '2', category: 'a' },
      ],
      b: [{ id: '3', category: 'b' }],
    });
  });

  it('create falla con ConflictException cuando category+value ya existen', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValueOnce([{ id: '1' }]);

    await expect(
      repo.create({
        category: 'loss_reason',
        value: 'sin stock',
        label: 'Sin stock',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('update sin patch devuelve la fila actual o NotFound si no existe', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValueOnce([
      { id: '1', category: 'a', value: 'x' },
    ]);

    await expect(repo.update('1', {})).resolves.toEqual({
      id: '1',
      category: 'a',
      value: 'x',
    });

    prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

    await expect(repo.update('404', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('update arma SQL dinamico y falla con NotFound si el update no retorna filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

    await expect(
      repo.update('7', { label: 'Nuevo', active: false }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'SET label = $2, active = $3, updated_at = now()',
      ),
      '7',
      'Nuevo',
      false,
    );
  });
});
