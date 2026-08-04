import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaTextCatalogRepository } from './text-catalog.repository';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new SimplificaTextCatalogRepository(prisma),
    prisma: prisma as any,
  };
}

const baseRow = {
  textCatalogId: 'tc-1',
  textId: 'welcome.greeting',
  version: 1,
  content: 'Hola, ¿en qué te ayudo?',
  channel: null,
  status: 'published',
  createdAt: new Date('2026-07-19T00:00:00.000Z'),
  updatedAt: new Date('2026-07-19T00:00:00.000Z'),
};

describe('SimplificaTextCatalogRepository', () => {
  describe('findByVersion', () => {
    it('sin channel consulta solo por versión (todas las filas de esa versión)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findByVersion(1);

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
      const [sql, ...params] = prisma.$queryRawUnsafe.mock.calls[0];
      expect(sql).toContain('WHERE version = $1');
      // Sin predicado de canal en el WHERE (channel sí aparece como columna
      // devuelta en el SELECT, pero no como filtro).
      expect(sql).not.toContain('channel =');
      expect(params).toEqual([1]);
    });

    it('con channel filtra por ese canal más los comunes (channel IS NULL)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findByVersion(2, 'whatsapp');

      expect(result).toEqual([baseRow]);
      const [sql, ...params] = prisma.$queryRawUnsafe.mock.calls[0];
      expect(sql).toContain('(channel = $2 OR channel IS NULL)');
      expect(params).toEqual([2, 'whatsapp']);
    });

    it('channel null explícito se trata como "sin filtro de canal"', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      await repo.findByVersion(3, null);

      const [sql, ...params] = prisma.$queryRawUnsafe.mock.calls[0];
      expect(sql).not.toContain('channel =');
      expect(params).toEqual([3]);
    });
  });

  describe('findStatusesByVersion (TASK-055)', () => {
    it('devuelve solo id/textId/status de las filas de una versión', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([
        { textCatalogId: 'tc-1', textId: 'a', status: 'approved' },
      ]);

      const result = await repo.findStatusesByVersion(1);

      expect(result).toEqual([
        { textCatalogId: 'tc-1', textId: 'a', status: 'approved' },
      ]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE version = $1'),
        1,
      );
    });
  });

  describe('transitionVersion (TASK-055)', () => {
    it('ejecuta el UPDATE con status = fromStatus como salvaguarda y devuelve el conteo', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$executeRawUnsafe.mockResolvedValueOnce(4);

      const result = await repo.transitionVersion(3, 'approved', 'published');

      expect(result).toBe(4);
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE version = $1 AND status = $2'),
        3,
        'approved',
        'published',
      );
    });
  });

  describe('findLatestPublishedVersion (TASK-055)', () => {
    it('devuelve el máximo version entre filas published', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([{ version: 4 }]);

      const result = await repo.findLatestPublishedVersion();

      expect(result).toBe(4);
    });

    it('devuelve null cuando no hay ninguna versión published', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([{ version: null }]);

      const result = await repo.findLatestPublishedVersion();

      expect(result).toBeNull();
    });
  });
});
