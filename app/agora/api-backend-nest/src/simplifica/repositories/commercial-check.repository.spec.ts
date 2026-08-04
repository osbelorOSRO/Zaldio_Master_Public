import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaCommercialCheckRepository } from './commercial-check.repository';

function makeRepo() {
  const tx = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  };
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $transaction: jest.fn((cb: (tx: typeof mockTx) => Promise<unknown>) =>
      cb(tx),
    ),
  } as unknown as PrismaService;
  const mockTx = tx;
  return {
    repo: new SimplificaCommercialCheckRepository(prisma),
    prisma: prisma as any,
    tx,
  };
}

const baseRow = {
  commercialCheckId: 'cc-1',
  sessionId: 'sess-1',
  checkType: 'rut' as const,
  subject: { rut: '12345678-9', lines: [] },
  precheckJobId: null,
  status: null,
  stageActual: 'linea_nueva',
  nuevoStage: null,
  result: null,
  flowId: 'linea_nueva',
  mode: 'habilitacion' as const,
  inputFingerprint: 'fp-1',
  attempt: 1,
  createdRevision: 0,
  replacedBy: null,
  evaluationStatus: 'requested' as const,
  businessOutcome: null,
  createdAt: new Date('2026-07-20T00:00:00.000Z'),
  updatedAt: new Date('2026-07-20T00:00:00.000Z'),
  completedAt: null,
};

const createInput = {
  sessionId: 'sess-1',
  flowId: 'linea_nueva',
  mode: 'habilitacion' as const,
  checkType: 'rut' as const,
  subject: { rut: '12345678-9', lines: [] },
  stageActual: 'linea_nueva',
  inputFingerprint: 'fp-1',
};

describe('SimplificaCommercialCheckRepository', () => {
  describe('createEvaluation', () => {
    it('checkpoint_not_found cuando no existe checkpoint para el sessionId', async () => {
      const { repo, tx } = makeRepo();
      tx.$queryRawUnsafe.mockResolvedValueOnce([]); // SELECT revision FOR UPDATE -> nada

      const result = await repo.createEvaluation(createInput);

      expect(result).toEqual({ outcome: 'checkpoint_not_found' });
      expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(1);
    });

    it('AC1: reutiliza la fila vigente cuando el fingerprint coincide (no inserta, no duplica)', async () => {
      const { repo, tx } = makeRepo();
      tx.$queryRawUnsafe
        .mockResolvedValueOnce([{ revision: 3 }]) // checkpoint
        .mockResolvedValueOnce([baseRow]); // current live, mismo fingerprint
      tx.$executeRawUnsafe.mockResolvedValueOnce(undefined); // sync checkpoint

      const result = await repo.createEvaluation(createInput);

      expect(result).toEqual({ outcome: 'reused', row: baseRow });
      // Solo 2 SELECT (checkpoint + vigente) — nunca llega al INSERT.
      expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(2);
      expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(1);
      expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('active_evaluation_id'),
        'sess-1',
        'cc-1',
      );
      // Corrección 2026-08-01: también activa el gate de entrada mientras la
      // evaluación reutilizada sigue vigente.
      expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('input_gated = true'),
        'sess-1',
        'cc-1',
      );
    });

    it('crea la fila cuando no hay ninguna evaluación vigente para el subject', async () => {
      const { repo, tx } = makeRepo();
      const inserted = { ...baseRow, commercialCheckId: 'cc-new' };
      tx.$queryRawUnsafe
        .mockResolvedValueOnce([{ revision: 3 }]) // checkpoint
        .mockResolvedValueOnce([]) // sin vigente actual
        .mockResolvedValueOnce([inserted]); // INSERT ... RETURNING
      tx.$executeRawUnsafe.mockResolvedValueOnce(undefined); // sync checkpoint

      const result = await repo.createEvaluation(createInput);

      expect(result).toEqual({ outcome: 'created', row: inserted });
      expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('active_evaluation_id'),
        'sess-1',
        'cc-new',
      );
      expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('input_gated = true'),
        'sess-1',
        'cc-new',
      );
    });

    it('sección 9.3.1: fingerprint distinto (corrección) supersede la vigente e inserta una fila nueva', async () => {
      const { repo, tx } = makeRepo();
      const current = { ...baseRow, inputFingerprint: 'fp-old', attempt: 1 };
      const inserted = {
        ...baseRow,
        commercialCheckId: 'cc-new',
        inputFingerprint: 'fp-new',
        attempt: 2,
      };
      tx.$queryRawUnsafe
        .mockResolvedValueOnce([{ revision: 3 }]) // checkpoint
        .mockResolvedValueOnce([current]) // vigente actual, fingerprint distinto
        .mockResolvedValueOnce([inserted]); // INSERT ... RETURNING
      tx.$executeRawUnsafe
        .mockResolvedValueOnce(undefined) // UPDATE superseded
        .mockResolvedValueOnce(undefined); // sync checkpoint

      const result = await repo.createEvaluation({
        ...createInput,
        inputFingerprint: 'fp-new',
      });

      expect(result).toEqual({ outcome: 'created', row: inserted });
      expect(tx.$executeRawUnsafe).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining("evaluation_status = 'superseded'"),
        'cc-1',
        expect.any(String),
      );
    });

    it('AC1: pierde la carrera de inserción concurrente (ON CONFLICT DO NOTHING) y recupera la fila vigente en vez de lanzar', async () => {
      const { repo, tx } = makeRepo();
      tx.$queryRawUnsafe
        .mockResolvedValueOnce([{ revision: 3 }]) // checkpoint
        .mockResolvedValueOnce([]) // sin vigente visible en este snapshot
        .mockResolvedValueOnce([]) // INSERT ... ON CONFLICT DO NOTHING -> sin fila (perdió la carrera)
        .mockResolvedValueOnce([baseRow]); // recuperación por fingerprint
      tx.$executeRawUnsafe.mockResolvedValueOnce(undefined); // sync checkpoint

      const result = await repo.createEvaluation(createInput);

      expect(result).toEqual({ outcome: 'reused', row: baseRow });
    });

    it('lanza si pierde la carrera y no hay fila vigente recuperable (estado inesperado)', async () => {
      const { repo, tx } = makeRepo();
      tx.$queryRawUnsafe
        .mockResolvedValueOnce([{ revision: 3 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]) // insert perdió la carrera
        .mockResolvedValueOnce([]); // pero tampoco hay fila recuperable

      await expect(repo.createEvaluation(createInput)).rejects.toThrow(
        /conflicto de input_fingerprint/,
      );
    });
  });

  describe('findLiveBySubject', () => {
    it('consulta por session_id + mode + estados vigentes', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findLiveBySubject('sess-1', 'habilitacion');

      expect(result).toEqual(baseRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('evaluation_status IN'),
        'sess-1',
        'habilitacion',
      );
    });

    it('devuelve null cuando no hay evaluación vigente', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.findLiveBySubject('sess-1', 'habilitacion');

      expect(result).toBeNull();
    });
  });

  describe('persistJobId', () => {
    it('actualiza precheck_job_id, status y evaluation_status=queued', async () => {
      const { repo, prisma } = makeRepo();
      const updated = {
        ...baseRow,
        precheckJobId: 'job-1',
        status: 'queued',
        evaluationStatus: 'queued' as const,
      };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([updated]);

      const result = await repo.persistJobId('cc-1', 'job-1');

      expect(result).toEqual(updated);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("evaluation_status = 'queued'"),
        'cc-1',
        'job-1',
      );
    });

    it('devuelve null si la fila no existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.persistJobId('cc-inexistente', 'job-1');

      expect(result).toBeNull();
    });
  });

  describe('findById', () => {
    it('selecciona por commercial_check_id', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findById('cc-1');

      expect(result).toEqual(baseRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE commercial_check_id = $1::uuid'),
        'cc-1',
      );
    });

    it('devuelve null si no existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.findById('cc-inexistente');

      expect(result).toBeNull();
    });
  });

  describe('markProcessing (TASK-022 AC1)', () => {
    it('actualiza evaluation_status/status al valor reportado por precheck', async () => {
      const { repo, prisma } = makeRepo();
      const updated = { ...baseRow, evaluationStatus: 'processing' as const };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([updated]);

      const result = await repo.markProcessing('cc-1', 'processing');

      expect(result).toEqual(updated);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('evaluation_status NOT IN'),
        'cc-1',
        'processing',
      );
    });

    it('no-op (null) cuando la fila ya está en un estado terminal', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]); // WHERE ... NOT IN terminal no matchea

      const result = await repo.markProcessing('cc-1', 'queued');

      expect(result).toBeNull();
    });
  });

  describe('recordQueuePosition (TASK-022 AC4)', () => {
    it('escribe result.queuePosition la primera vez', async () => {
      const { repo, prisma } = makeRepo();
      const updated = { ...baseRow, result: { queuePosition: 3 } };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([updated]);

      const result = await repo.recordQueuePosition('cc-1', 3);

      expect(result).toEqual(updated);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("NOT (result ? 'queuePosition')"),
        'cc-1',
        3,
      );
    });

    it('no-op (null) si ya había un queuePosition guardado — a lo sumo una escritura', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]); // el WHERE excluye la fila (ya tiene queuePosition)

      const result = await repo.recordQueuePosition('cc-1', 5);

      expect(result).toBeNull();
    });
  });

  describe('completeWithDecision (TASK-022 AC1/AC3)', () => {
    it('persiste result + business_outcome y marca evaluation_status=completed', async () => {
      const { repo, prisma } = makeRepo();
      const updated = {
        ...baseRow,
        evaluationStatus: 'completed' as const,
        businessOutcome: 'eligible',
        result: { isEligible: true },
      };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([updated]);

      const result = await repo.completeWithDecision('cc-1', {
        result: { isEligible: true },
        businessOutcome: 'eligible',
      });

      expect(result).toEqual(updated);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("evaluation_status = 'completed'"),
        'cc-1',
        JSON.stringify({ isEligible: true }),
        'eligible',
      );
    });

    it('idempotente: devuelve null si la fila ya estaba en un estado terminal (reproceso post-terminal)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.completeWithDecision('cc-1', {
        result: { isEligible: true },
        businessOutcome: 'eligible',
      });

      expect(result).toBeNull();
    });
  });

  describe('markTimedOut (TASK-022 AC2)', () => {
    it('marca evaluation_status=timed_out con business_outcome NULL (nunca comercial)', async () => {
      const { repo, prisma } = makeRepo();
      const updated = {
        ...baseRow,
        evaluationStatus: 'timed_out' as const,
        businessOutcome: null,
      };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([updated]);

      const result = await repo.markTimedOut('cc-1');

      expect(result).toEqual(updated);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("evaluation_status = 'timed_out'"),
        'cc-1',
      );
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('business_outcome = NULL'),
        'cc-1',
      );
    });

    it('idempotente: no-op si ya está en un estado terminal', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.markTimedOut('cc-1');

      expect(result).toBeNull();
    });
  });

  describe('markFailed (TASK-022 AC2)', () => {
    it('marca evaluation_status=failed con business_outcome NULL (nunca comercial)', async () => {
      const { repo, prisma } = makeRepo();
      const updated = {
        ...baseRow,
        evaluationStatus: 'failed' as const,
        businessOutcome: null,
      };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([updated]);

      const result = await repo.markFailed('cc-1');

      expect(result).toEqual(updated);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("evaluation_status = 'failed'"),
        'cc-1',
      );
    });

    it('idempotente: no-op si ya está en un estado terminal', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([]);

      const result = await repo.markFailed('cc-1');

      expect(result).toBeNull();
    });
  });
});
