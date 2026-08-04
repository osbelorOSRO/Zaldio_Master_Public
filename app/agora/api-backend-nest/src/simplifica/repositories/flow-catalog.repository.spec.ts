import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaFlowCatalogRepository } from './flow-catalog.repository';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new SimplificaFlowCatalogRepository(prisma),
    prisma: prisma as any,
  };
}

const baseRow = {
  flowCatalogId: 'fc-1',
  flowId: 'portabilidad_postpago',
  version: 1,
  definition: { inicio: {}, fin: {} },
  status: 'draft',
  createdAt: new Date('2026-07-22T00:00:00.000Z'),
  updatedAt: new Date('2026-07-22T00:00:00.000Z'),
};

describe('SimplificaFlowCatalogRepository', () => {
  describe('findByVersion', () => {
    it('consulta todas las filas de esa versión ordenadas por flow_id', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findByVersion(1);

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE version = $1'),
        1,
      );
    });
  });

  describe('findByFlowIdAndVersion', () => {
    it('devuelve la fila puntual (flow_id, version)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findByFlowIdAndVersion(
        'portabilidad_postpago',
        1,
      );

      expect(result).toEqual(baseRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('flow_id = $1 AND version = $2'),
        'portabilidad_postpago',
        1,
      );
    });

    it('devuelve null cuando no existe la fila', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.findByFlowIdAndVersion('inexistente', 99);

      expect(result).toBeNull();
    });
  });

  describe('findStatusesByVersion', () => {
    it('devuelve solo id/flowId/status de las filas de una versión', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([
        { flowCatalogId: 'fc-1', flowId: 'a', status: 'approved' },
      ]);

      const result = await repo.findStatusesByVersion(1);

      expect(result).toEqual([
        { flowCatalogId: 'fc-1', flowId: 'a', status: 'approved' },
      ]);
    });
  });

  describe('transitionVersion', () => {
    it('ejecuta el UPDATE con status = fromStatus como salvaguarda y devuelve el conteo', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$executeRawUnsafe.mockResolvedValueOnce(3);

      const result = await repo.transitionVersion(2, 'approved', 'published');

      expect(result).toBe(3);
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE version = $1 AND status = $2'),
        2,
        'approved',
        'published',
      );
    });
  });

  describe('findLatestPublishedVersion', () => {
    it('devuelve el máximo version entre filas published', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([{ version: 5 }]);

      const result = await repo.findLatestPublishedVersion();

      expect(result).toBe(5);
    });

    it('devuelve null cuando no hay ninguna versión published', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([{ version: null }]);

      const result = await repo.findLatestPublishedVersion();

      expect(result).toBeNull();
    });
  });
});
