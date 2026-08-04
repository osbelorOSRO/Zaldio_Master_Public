import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaCheckpointRepository } from './checkpoint.repository';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new SimplificaCheckpointRepository(prisma),
    prisma: prisma as any,
  };
}

const baseRow = {
  checkpointId: 'cp-1',
  sessionId: 'sess-1',
  actorId: 'actor-1',
  flowId: 'sin_clasificar',
  flowVersion: 1,
  nodeId: 'inicio',
  revision: 0,
  pendingFocusId: null,
  activeEvaluationId: null,
  status: 'active',
  textCatalogVersion: 1,
  offerCatalogSnapshot: 'sha256:abc',
  promptVersion: 1,
  schemaVersion: 1,
  createdAt: new Date('2026-07-19T00:00:00.000Z'),
  updatedAt: new Date('2026-07-19T00:00:00.000Z'),
};

describe('SimplificaCheckpointRepository', () => {
  describe('createInitial', () => {
    it('inserta y devuelve la fila cuando no existe conflicto (primer bootstrap)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.createInitial({
        sessionId: 'sess-1',
        actorId: 'actor-1',
        flowId: 'sin_clasificar',
        flowVersion: 1,
        nodeId: 'inicio',
        textCatalogVersion: 1,
        offerCatalogSnapshot: 'sha256:abc',
        promptVersion: 1,
        schemaVersion: 1,
      });

      expect(result).toEqual(baseRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
    });

    it('en conflicto (ON CONFLICT DO NOTHING) recupera la fila existente en vez de duplicar', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([]) // INSERT ... ON CONFLICT DO NOTHING -> sin fila
        .mockResolvedValueOnce([baseRow]); // findBySessionId de respaldo

      const result = await repo.createInitial({
        sessionId: 'sess-1',
        actorId: 'actor-1',
        flowId: 'sin_clasificar',
        flowVersion: 1,
        nodeId: 'inicio',
        textCatalogVersion: 1,
        offerCatalogSnapshot: 'sha256:abc',
        promptVersion: 1,
        schemaVersion: 1,
      });

      expect(result).toEqual(baseRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(2);
    });
  });

  describe('updateWithExpectedRevision — cálculo de revisión', () => {
    it('aplica y devuelve la fila con revisión incrementada cuando expectedRevision coincide', async () => {
      const { repo, prisma } = makeRepo();
      const updatedRow = { ...baseRow, revision: 1, nodeId: 'rut.capture' };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([updatedRow]);

      const result = await repo.updateWithExpectedRevision({
        sessionId: 'sess-1',
        expectedRevision: 0,
        nodeId: 'rut.capture',
      });

      expect(result).toEqual({ outcome: 'applied', row: updatedRow });
    });

    it('devuelve conflict con la revisión real cuando expectedRevision no coincide (checkpoint sigue activo)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([]) // UPDATE ... WHERE revision = $2 -> 0 filas
        .mockResolvedValueOnce([{ ...baseRow, revision: 5, status: 'active' }]); // findBySessionId

      const result = await repo.updateWithExpectedRevision({
        sessionId: 'sess-1',
        expectedRevision: 0,
        nodeId: 'rut.capture',
      });

      expect(result).toEqual({ outcome: 'conflict', currentRevision: 5 });
    });

    it('devuelve not_found cuando el checkpoint no existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await repo.updateWithExpectedRevision({
        sessionId: 'sess-inexistente',
        expectedRevision: 0,
        nodeId: 'rut.capture',
      });

      expect(result).toEqual({ outcome: 'not_found' });
    });
  });

  describe('validación de estados terminales', () => {
    it('markTerminal rechaza un status no terminal antes de tocar la BD', async () => {
      const { repo, prisma } = makeRepo();

      await expect(
        repo.markTerminal({
          sessionId: 'sess-1',
          expectedRevision: 0,
          // 'active' es un CheckpointStatus válido a nivel de tipos (es uno
          // de los 8 valores del CHECK constraint) pero no es terminal —
          // la validación de runtime es la que debe rechazarlo.
          terminalStatus: 'active',
        }),
      ).rejects.toThrow(/no es un status terminal/);
      expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
    });

    it('updateWithExpectedRevision distingue terminal de conflict cuando el checkpoint ya no está activo', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([]) // UPDATE falla: status != 'active'
        .mockResolvedValueOnce([
          { ...baseRow, revision: 3, status: 'completed' },
        ]);

      const result = await repo.updateWithExpectedRevision({
        sessionId: 'sess-1',
        expectedRevision: 3,
        nodeId: 'x',
      });

      expect(result).toEqual({
        outcome: 'terminal',
        currentStatus: 'completed',
        currentRevision: 3,
      });
    });

    it('markTerminal con status terminal válido delega en updateWithExpectedRevision', async () => {
      const { repo, prisma } = makeRepo();
      const closedRow = { ...baseRow, revision: 1, status: 'completed' };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([closedRow]);

      const result = await repo.markTerminal({
        sessionId: 'sess-1',
        expectedRevision: 0,
        terminalStatus: 'completed',
      });

      expect(result).toEqual({ outcome: 'applied', row: closedRow });
    });
  });

  describe('consultas auxiliares', () => {
    it('findActiveWithStaleEvaluation filtra por active_evaluation_id + status + antigüedad', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findActiveWithStaleEvaluation(3);

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('active_evaluation_id IS NOT NULL'),
        3,
      );
    });

    it('findReferencingFlowVersion consulta por flow_id + flow_version', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findReferencingFlowVersion(
        'portabilidad_postpago',
        2,
      );

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('flow_id = $1 AND flow_version = $2'),
        'portabilidad_postpago',
        2,
      );
    });

    it('findReferencingTextCatalogVersion consulta por text_catalog_version + status active (sección 11.3)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findReferencingTextCatalogVersion(2);

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining(
          "text_catalog_version = $1 AND status = 'active'",
        ),
        2,
      );
    });

    it('findReferencingPromptVersion consulta por prompt_version + status active (sección 11.3)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findReferencingPromptVersion(2);

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining("prompt_version = $1 AND status = 'active'"),
        2,
      );
    });
  });

  describe('migrateFlowVersion (sección 11.4/16.13)', () => {
    it('aplica y devuelve la fila con flow_version reasignado + revisión incrementada', async () => {
      const { repo, prisma } = makeRepo();
      const migratedRow = { ...baseRow, revision: 1, flowVersion: 2 };
      prisma.$queryRawUnsafe.mockResolvedValueOnce([migratedRow]);

      const result = await repo.migrateFlowVersion({
        sessionId: 'sess-1',
        expectedRevision: 0,
        targetFlowVersion: 2,
      });

      expect(result).toEqual({ outcome: 'applied', row: migratedRow });
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('flow_version = $3'),
        'sess-1',
        0,
        2,
      );
    });

    it('devuelve terminal cuando el checkpoint ya no está activo', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([]) // UPDATE falla: status != 'active'
        .mockResolvedValueOnce([
          { ...baseRow, revision: 3, status: 'handed_off' },
        ]);

      const result = await repo.migrateFlowVersion({
        sessionId: 'sess-1',
        expectedRevision: 3,
        targetFlowVersion: 2,
      });

      expect(result).toEqual({
        outcome: 'terminal',
        currentStatus: 'handed_off',
        currentRevision: 3,
      });
    });

    it('devuelve conflict cuando expectedRevision no coincide (checkpoint sigue activo)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ ...baseRow, revision: 5, status: 'active' }]);

      const result = await repo.migrateFlowVersion({
        sessionId: 'sess-1',
        expectedRevision: 0,
        targetFlowVersion: 2,
      });

      expect(result).toEqual({ outcome: 'conflict', currentRevision: 5 });
    });

    it('devuelve not_found cuando el checkpoint no existe', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await repo.migrateFlowVersion({
        sessionId: 'sess-inexistente',
        expectedRevision: 0,
        targetFlowVersion: 2,
      });

      expect(result).toEqual({ outcome: 'not_found' });
    });
  });
});
