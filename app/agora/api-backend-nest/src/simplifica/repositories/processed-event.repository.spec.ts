import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaProcessedEventRepository } from './processed-event.repository';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new SimplificaProcessedEventRepository(prisma),
    prisma: prisma as any,
  };
}

const baseRow = {
  eventId: 'eval_result:cc-1',
  sessionId: 'sess-1',
  commercialCheckId: 'cc-1',
  processedAt: new Date('2026-07-20T00:00:00.000Z'),
  outcome: 'applied' as const,
  reason: null,
};

describe('SimplificaProcessedEventRepository', () => {
  describe('insertIfNew', () => {
    it('inserta la fila y devuelve inserted', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.insertIfNew({
        eventId: 'eval_result:cc-1',
        sessionId: 'sess-1',
        commercialCheckId: 'cc-1',
        outcome: 'applied',
        reason: null,
      });

      expect(result).toEqual({ outcome: 'inserted', row: baseRow });
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining(
          "ON CONFLICT (event_id) WHERE outcome = 'applied' DO NOTHING",
        ),
        'eval_result:cc-1',
        'sess-1',
        'cc-1',
        'applied',
        null,
      );
    });

    it('AC3: eventId ya insertado -> devuelve duplicate (idempotencia)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]); // ON CONFLICT DO NOTHING -> sin fila

      const result = await repo.insertIfNew({
        eventId: 'eval_result:cc-1',
        sessionId: 'sess-1',
        commercialCheckId: 'cc-1',
        outcome: 'applied',
        reason: null,
      });

      expect(result).toEqual({ outcome: 'duplicate' });
    });

    it('registra outcome discarded con reason para auditoría', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([
        { ...baseRow, outcome: 'discarded', reason: 'SUPERSEDED' },
      ]);

      await repo.insertIfNew({
        eventId: 'eval_result:cc-1',
        sessionId: 'sess-1',
        commercialCheckId: 'cc-1',
        outcome: 'discarded',
        reason: 'SUPERSEDED',
      });

      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.any(String),
        'eval_result:cc-1',
        'sess-1',
        'cc-1',
        'discarded',
        'SUPERSEDED',
      );
    });
  });

  describe('findByEventId', () => {
    it('devuelve la fila si existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findByEventId('eval_result:cc-1');

      expect(result).toEqual(baseRow);
    });

    it('devuelve null si no existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.findByEventId('eval_result:inexistente');

      expect(result).toBeNull();
    });
  });
});
