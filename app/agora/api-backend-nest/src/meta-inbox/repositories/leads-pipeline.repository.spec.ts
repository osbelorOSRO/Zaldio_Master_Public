import { LeadsPipelineRepository } from './leads-pipeline.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new LeadsPipelineRepository(prisma),
    prisma: prisma as any,
  };
}

describe('LeadsPipelineRepository', () => {
  it('findLeads arma filtros, paginación y count con parámetros consistentes', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe
      .mockResolvedValueOnce([{ session_id: 'sess-1' }])
      .mockResolvedValueOnce([{ total: 3 }]);

    const result = await repo.findLeads({
      dateFrom: '2026-05-01T00:00:00.000Z',
      dateTo: '2026-05-31T23:59:59.999Z',
      status: 'OPEN',
      mode: 'HUMAN',
      flow: 'ventas',
      canal: 'meta_ads',
      anuncio: 'con',
      limit: 25,
      offset: 50,
    } as any);

    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(`t.thread_status = $3`),
      '2026-05-01T00:00:00.000Z',
      '2026-05-31T23:59:59.999Z',
      'OPEN',
      'HUMAN',
      'ventas',
      'meta_ads',
      25,
      50,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining(`lt.tiene_anuncio = true`),
      '2026-05-01T00:00:00.000Z',
      '2026-05-31T23:59:59.999Z',
      'OPEN',
      'HUMAN',
      'ventas',
      'meta_ads',
    );
    expect(result).toEqual({
      items: [{ session_id: 'sess-1' }],
      total: 3,
    });
  });

  it('findPipelineRows usa hard cap 500 y soporta flow=null', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findPipelineRows({
      dateFrom: '2026-05-01T00:00:00.000Z',
      dateTo: '2026-05-31T23:59:59.999Z',
      flow: 'null',
      status: 'OPEN',
    } as any);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        `COALESCE(t.thread_flow, sf.derived_flow) IS NULL`,
      ),
      '2026-05-01T00:00:00.000Z',
      '2026-05-31T23:59:59.999Z',
      'OPEN',
      500,
    );
  });

  it('getFlowStageOrder devuelve ["inicio"] para flow null o "null" sin consultar DB', async () => {
    const { repo, prisma } = makeRepo();

    await expect(repo.getFlowStageOrder(null)).resolves.toEqual(['inicio']);
    await expect(repo.getFlowStageOrder('null')).resolves.toEqual(['inicio']);
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });

  it('getFlowStageOrder consulta y mapea stage_actual cuando hay flow real', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([
      { stage_actual: 'inicio' },
      { stage_actual: 'calificacion' },
    ]);

    const result = await repo.getFlowStageOrder('ventas');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`WHERE thread_flow = $1 AND activo = true`),
      'ventas',
    );
    expect(result).toEqual(['inicio', 'calificacion']);
  });
});
