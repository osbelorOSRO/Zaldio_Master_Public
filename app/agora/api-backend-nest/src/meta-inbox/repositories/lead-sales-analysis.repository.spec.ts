import { LeadSalesAnalysisRepository } from './lead-sales-analysis.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new LeadSalesAnalysisRepository(prisma),
    prisma: prisma as any,
  };
}

describe('LeadSalesAnalysisRepository', () => {
  it('findContactInfoBySession devuelve fallback nulo cuando no hay filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    const result = await repo.findContactInfoBySession('sess-1');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('FROM threads t'),
      'sess-1',
    );
    expect(result).toEqual({ displayName: null, rut: null });
  });

  it('existsThreadSession retorna true cuando el SELECT devuelve fila', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ id: 'abc' }]);

    await expect(repo.existsThreadSession('sess-1')).resolves.toBe(true);
  });

  it('upsert transforma verbalizationTags a literal text[] de PostgreSQL', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ sessionId: 'sess-1' }]);

    await repo.upsert('sess-1', {
      leadType: 'DESCONOCIDO',
      ageRange: 'NO_DEFINIDO',
      sex: 'NO_IDENTIFICADO',
      customerType: 'nuevo',
      purchaseIntent: 'alta',
      result: 'EN_PROCESO',
      planContracted: null,
      saleType: null,
      lossReason: null,
      verbalizationTags: ['uno', 'dos'],
      verbalizationText: 'texto',
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO lead_sales_analysis'),
      'sess-1',
      'DESCONOCIDO',
      'NO_DEFINIDO',
      'NO_IDENTIFICADO',
      'nuevo',
      'alta',
      'EN_PROCESO',
      null,
      null,
      null,
      '{"uno","dos"}',
      'texto',
    );
  });

  it('patchFromN8n usa {} cuando verbalizationTags llega vacío', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ sessionId: 'sess-1' }]);

    await repo.patchFromN8n('sess-1', {
      ageRange: 'NO_DEFINIDO',
      verbalizationTags: [],
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE lead_sales_analysis SET'),
      'sess-1',
      null,
      'NO_DEFINIDO',
      null,
      null,
      null,
      '{}',
      null,
    );
  });

  it('findResultBySession retorna null cuando la query no trae filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await expect(repo.findResultBySession('sess-1')).resolves.toBeNull();
  });
});
