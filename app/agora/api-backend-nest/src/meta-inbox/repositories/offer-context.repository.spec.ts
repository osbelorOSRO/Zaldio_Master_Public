import { OfferContextRepository } from './offer-context.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new OfferContextRepository(prisma),
    prisma: prisma as any,
  };
}

describe('OfferContextRepository', () => {
  it('insertOfferEvent persiste numerics casteados y retorna la primera fila', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ id: 'evt-1' }]);

    const result = await repo.insertOfferEvent({
      sessionId: 'sess-1',
      stageActual: 'oferta',
      tipo: 'plan',
      codigo: 'P1',
      nombrePlan: 'Plan 1',
      precioBase: 9990,
      descripcion: 'Desc',
      precioNormal: 12990,
      urlArchivo: 'https://x',
      decision: 'shown',
      idempotencyKey: 'offer:decision-1:0',
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('$6::numeric'),
      'sess-1',
      'oferta',
      'plan',
      'P1',
      'Plan 1',
      9990,
      'Desc',
      12990,
      'https://x',
      'shown',
      'offer:decision-1:0',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (idempotency_key)'),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      'offer:decision-1:0',
    );
    expect(result).toEqual({ id: 'evt-1' });
  });

  it('updateOfferEvent devuelve null cuando el update no retorna filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    const result = await repo.updateOfferEvent('evt-2', {
      sessionId: 'sess-2',
      stageActual: 'cierre',
      tipo: 'plan',
      codigo: 'P2',
      nombrePlan: 'Plan 2',
      precioBase: 10990,
      descripcion: null,
      precioNormal: null,
      urlArchivo: null,
      decision: 'accepted',
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('updated_at = now()'),
      'evt-2',
      'sess-2',
      'cierre',
      'plan',
      'P2',
      'Plan 2',
      10990,
      null,
      null,
      null,
      'accepted',
    );
    expect(result).toBeNull();
  });

  it('listOfferEvents resuelve filtros opcionales con null params y limite fijo 500', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.listOfferEvents({
      sessionId: 'sess-9',
      codigo: undefined,
      decision: 'shown',
      stageActual: undefined,
      tipo: 'plan',
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('($2::text IS NULL OR codigo = $2)'),
      'sess-9',
      null,
      'shown',
      null,
      'plan',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 500'),
      'sess-9',
      null,
      'shown',
      null,
      'plan',
    );
  });

  it('findOfferPlanByCode devuelve null cuando no existe plan', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await expect(repo.findOfferPlanByCode('NOPE')).resolves.toBeNull();
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('FROM precios_planes'),
      'NOPE',
    );
  });
});
