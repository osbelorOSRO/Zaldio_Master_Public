import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaEvaluationCallbackRepository } from './evaluation-callback.repository';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new SimplificaEvaluationCallbackRepository(prisma),
    prisma: prisma as any,
  };
}

const baseRow = {
  callbackId: 'cb-1',
  commercialCheckId: 'cc-1',
  sessionId: 'sess-1',
  mode: 'habilitacion',
  inputFingerprint: 'fp-1',
  payload: { evaluationStatus: 'completed' },
  idempotencyKey: 'simplifica_eval_callback:cc-1',
  status: 'pending' as const,
  attempts: 0,
  nextAttemptAt: new Date('2026-07-20T00:00:00.000Z'),
  deliveredAt: null,
  createdAt: new Date('2026-07-20T00:00:00.000Z'),
  updatedAt: new Date('2026-07-20T00:00:00.000Z'),
};

const baseInput = {
  commercialCheckId: 'cc-1',
  sessionId: 'sess-1',
  mode: 'habilitacion' as const,
  inputFingerprint: 'fp-1',
  payload: { evaluationStatus: 'completed' },
  idempotencyKey: 'simplifica_eval_callback:cc-1',
};

describe('SimplificaEvaluationCallbackRepository', () => {
  describe('enqueueCallback', () => {
    it('inserta el registro de callback y lo devuelve', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.enqueueCallback(baseInput);

      expect(result).toEqual({ outcome: 'inserted', row: baseRow });
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT (idempotency_key) DO NOTHING'),
        'cc-1',
        'sess-1',
        'habilitacion',
        'fp-1',
        JSON.stringify({ evaluationStatus: 'completed' }),
        'simplifica_eval_callback:cc-1',
      );
    });

    it('AC3: reintentar con la misma idempotencyKey no duplica — devuelve already_exists', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]); // ON CONFLICT DO NOTHING -> sin fila

      const result = await repo.enqueueCallback(baseInput);

      expect(result).toEqual({ outcome: 'already_exists' });
    });

    it('normaliza inputFingerprint ausente a null', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      await repo.enqueueCallback({
        commercialCheckId: 'cc-1',
        sessionId: 'sess-1',
        mode: 'salto_rut',
        payload: {},
        idempotencyKey: 'simplifica_eval_callback:cc-1',
      });

      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.any(String),
        'cc-1',
        'sess-1',
        'salto_rut',
        null,
        JSON.stringify({}),
        'simplifica_eval_callback:cc-1',
      );
    });
  });

  describe('findByCommercialCheckId', () => {
    it('devuelve la fila si existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findByCommercialCheckId('cc-1');

      expect(result).toEqual(baseRow);
    });

    it('devuelve null si no existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.findByCommercialCheckId('cc-inexistente');

      expect(result).toBeNull();
    });
  });

  describe('markDelivered', () => {
    it('transiciona a delivered y fija delivered_at', async () => {
      const { repo, prisma } = makeRepo();
      const deliveredRow = { ...baseRow, status: 'delivered' as const };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([deliveredRow]);

      const result = await repo.markDelivered('cb-1');

      expect(result).toEqual(deliveredRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("status = 'delivered'"),
        'cb-1',
      );
    });

    it('guardado de idempotencia: fila ya delivered/dead_letter -> no reescribe (devuelve null)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.markDelivered('cb-1');

      expect(result).toBeNull();
    });
  });

  describe('markDiscarded', () => {
    it('transiciona a dead_letter (estado terminal, nunca reintentable)', async () => {
      const { repo, prisma } = makeRepo();
      const discardedRow = { ...baseRow, status: 'dead_letter' as const };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([discardedRow]);

      const result = await repo.markDiscarded('cb-1');

      expect(result).toEqual(discardedRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("status = 'dead_letter'"),
        'cb-1',
      );
    });

    it('guardado de idempotencia: fila ya terminal -> no reescribe (devuelve null)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.markDiscarded('cb-1');

      expect(result).toBeNull();
    });
  });

  describe('findDueCallbacks (TASK-024, Camino B)', () => {
    it('consulta pending/failed con next_attempt_at vencido, ordenado y acotado', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);
      const now = new Date('2026-07-20T00:10:00.000Z');

      const result = await repo.findDueCallbacks(now, 25);

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("status IN ('pending', 'failed')"),
        now,
        25,
      );
    });

    it('default limit 50 si no se pasa', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      await repo.findDueCallbacks(new Date());

      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Date),
        50,
      );
    });
  });

  describe('recordDeliveryFailure (TASK-024, Camino B)', () => {
    const backoffOptions = {
      baseBackoffMs: 5000,
      maxBackoffMs: 300000,
      maxAttempts: 10,
    };

    it('incrementa attempts y aplica backoff, pasando los parámetros de configuración', async () => {
      const { repo, prisma } = makeRepo();
      const failedRow = { ...baseRow, status: 'failed' as const, attempts: 1 };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([failedRow]);

      const result = await repo.recordDeliveryFailure('cb-1', backoffOptions);

      expect(result).toEqual(failedRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('attempts = attempts + 1'),
        'cb-1',
        5000,
        300000,
        10,
      );
    });

    it('guardado de idempotencia: fila ya delivered/dead_letter -> no reescribe (devuelve null)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.recordDeliveryFailure('cb-1', backoffOptions);

      expect(result).toBeNull();
    });
  });
});
