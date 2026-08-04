import { SimplificaAdminAuditRepository } from '../repositories/admin-audit.repository';
import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import { SimplificaFlowCatalogRepository } from '../repositories/flow-catalog.repository';
import { SimplificaCheckpointMigrationService } from './checkpoint-migration.service';

function makeService() {
  const checkpoints = {
    findBySessionId: jest.fn(),
    migrateFlowVersion: jest.fn(),
  } as unknown as jest.Mocked<SimplificaCheckpointRepository>;
  const flowCatalog = {
    findByFlowIdAndVersion: jest.fn(),
  } as unknown as jest.Mocked<SimplificaFlowCatalogRepository>;
  const adminAudit = {
    record: jest.fn(),
  } as unknown as jest.Mocked<SimplificaAdminAuditRepository>;

  const service = new SimplificaCheckpointMigrationService(
    checkpoints,
    flowCatalog,
    adminAudit,
  );
  return { service, checkpoints, flowCatalog, adminAudit };
}

const activeCheckpoint = {
  checkpointId: 'cp-1',
  sessionId: 'sess-1',
  actorId: 'actor-1',
  flowId: 'portabilidad_postpago',
  flowVersion: 1,
  nodeId: 'rut.capture',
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

describe('SimplificaCheckpointMigrationService (sección 11.4/16.13)', () => {
  it('sessionId sin checkpoint → NOT_FOUND', async () => {
    const { service, checkpoints } = makeService();
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(null);

    await expect(
      service.migrate({
        sessionId: 'sess-inexistente',
        targetFlowVersion: 2,
        reason: 'x',
        performedBy: 'admin@zaldio',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('Check 1: checkpoint terminal se rechaza (CHECKPOINT_TERMINAL)', async () => {
    const { service, checkpoints, flowCatalog } = makeService();
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue({
      ...activeCheckpoint,
      status: 'handed_off',
    });

    await expect(
      service.migrate({
        sessionId: 'sess-1',
        targetFlowVersion: 2,
        reason: 'x',
        performedBy: 'admin@zaldio',
      }),
    ).rejects.toMatchObject({ code: 'CHECKPOINT_TERMINAL' });
    expect(flowCatalog.findByFlowIdAndVersion).not.toHaveBeenCalled();
  });

  it('versión destino inexistente → NOT_FOUND', async () => {
    const { service, checkpoints, flowCatalog } = makeService();
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(
      activeCheckpoint,
    );
    (flowCatalog.findByFlowIdAndVersion as jest.Mock).mockResolvedValue(null);

    await expect(
      service.migrate({
        sessionId: 'sess-1',
        targetFlowVersion: 99,
        reason: 'x',
        performedBy: 'admin@zaldio',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('Check 2: nodeId actual no existe en la versión destino → VALIDATION_ERROR, no inventa un nodo equivalente', async () => {
    const { service, checkpoints, flowCatalog, adminAudit } = makeService();
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(
      activeCheckpoint,
    );
    (flowCatalog.findByFlowIdAndVersion as jest.Mock).mockResolvedValue({
      flowCatalogId: 'fc-2',
      flowId: 'portabilidad_postpago',
      version: 2,
      definition: { inicio: {}, oferta: {} }, // sin 'rut.capture'
      status: 'published',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      service.migrate({
        sessionId: 'sess-1',
        targetFlowVersion: 2,
        reason: 'x',
        performedBy: 'admin@zaldio',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(adminAudit.record).not.toHaveBeenCalled();
  });

  it('migración válida: aplica, audita el evento (Check 3) y devuelve { revision, flowVersion }', async () => {
    const { service, checkpoints, flowCatalog, adminAudit } = makeService();
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(
      activeCheckpoint,
    );
    (flowCatalog.findByFlowIdAndVersion as jest.Mock).mockResolvedValue({
      flowCatalogId: 'fc-2',
      flowId: 'portabilidad_postpago',
      version: 2,
      definition: { 'rut.capture': {}, oferta: {} },
      status: 'published',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    (checkpoints.migrateFlowVersion as jest.Mock).mockResolvedValue({
      outcome: 'applied',
      row: { ...activeCheckpoint, flowVersion: 2, revision: 1 },
    });

    const result = await service.migrate({
      sessionId: 'sess-1',
      targetFlowVersion: 2,
      reason: 'nodo actualizado',
      performedBy: 'admin@zaldio',
    });

    expect(result).toEqual({ revision: 1, flowVersion: 2 });
    expect(checkpoints.migrateFlowVersion).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      expectedRevision: 0,
      targetFlowVersion: 2,
    });
    expect(adminAudit.record).toHaveBeenCalledWith({
      actionType: 'flow_migration',
      sessionId: 'sess-1',
      performedBy: 'admin@zaldio',
      fromVersion: 1,
      toVersion: 2,
      reason: 'nodo actualizado',
    });
  });

  it('conflicto de revisión durante la aplicación → REVISION_CONFLICT, sin auditar', async () => {
    const { service, checkpoints, flowCatalog, adminAudit } = makeService();
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(
      activeCheckpoint,
    );
    (flowCatalog.findByFlowIdAndVersion as jest.Mock).mockResolvedValue({
      flowCatalogId: 'fc-2',
      flowId: 'portabilidad_postpago',
      version: 2,
      definition: { 'rut.capture': {} },
      status: 'published',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    (checkpoints.migrateFlowVersion as jest.Mock).mockResolvedValue({
      outcome: 'conflict',
      currentRevision: 5,
    });

    await expect(
      service.migrate({
        sessionId: 'sess-1',
        targetFlowVersion: 2,
        reason: 'x',
        performedBy: 'admin@zaldio',
      }),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(adminAudit.record).not.toHaveBeenCalled();
  });
});
