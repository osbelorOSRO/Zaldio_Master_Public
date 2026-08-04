import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaPromptCatalogRepository } from './prompt-catalog.repository';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new SimplificaPromptCatalogRepository(prisma),
    prisma: prisma as any,
  };
}

const baseRow = {
  promptCatalogId: 'pc-1',
  promptId: 'resolutor.system',
  version: 1,
  content: 'Eres un asistente comercial de Movistar Chile.',
  status: 'draft',
  createdAt: new Date('2026-07-22T00:00:00.000Z'),
  updatedAt: new Date('2026-07-22T00:00:00.000Z'),
};

describe('SimplificaPromptCatalogRepository', () => {
  describe('findByVersion', () => {
    it('consulta todas las filas de esa versión ordenadas por prompt_id', async () => {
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

  describe('findByPromptIdAndVersion', () => {
    it('devuelve la fila puntual (prompt_id, version)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findByPromptIdAndVersion('resolutor.system', 1);

      expect(result).toEqual(baseRow);
    });

    it('devuelve null cuando no existe la fila', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.findByPromptIdAndVersion('inexistente', 99);

      expect(result).toBeNull();
    });
  });

  describe('transitionVersion', () => {
    it('ejecuta el UPDATE con status = fromStatus como salvaguarda y devuelve el conteo', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$executeRawUnsafe.mockResolvedValueOnce(2);

      const result = await repo.transitionVersion(
        2,
        'published',
        'rolled_back',
      );

      expect(result).toBe(2);
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE version = $1 AND status = $2'),
        2,
        'published',
        'rolled_back',
      );
    });
  });

  describe('findLatestPublishedVersion', () => {
    it('devuelve el máximo version entre filas published', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([{ version: 7 }]);

      const result = await repo.findLatestPublishedVersion();

      expect(result).toBe(7);
    });

    it('devuelve null cuando no hay ninguna versión published', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([{ version: null }]);

      const result = await repo.findLatestPublishedVersion();

      expect(result).toBeNull();
    });
  });
});
