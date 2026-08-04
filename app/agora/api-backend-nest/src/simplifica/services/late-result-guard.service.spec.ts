import { SimplificaLateResultGuardService } from './late-result-guard.service';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';

function makeService() {
  const checkpointRepo = {
    findBySessionId: jest.fn(),
    // Métodos de escritura del checkpoint — nunca deben llamarse desde este
    // guard (sección 9.4: "un resultado tardío se ignora y audita, nunca se
    // aplica al flujo"). Se incluyen acá para poder afirmar `not.toHaveBeenCalled()`.
    updateWithExpectedRevision: jest.fn(),
    markTerminal: jest.fn(),
  };
  const commercialCheckRepo = {
    findById: jest.fn(),
  };
  const callbackRepo = {
    findByCommercialCheckId: jest.fn(),
    markDelivered: jest.fn().mockResolvedValue(null),
    markDiscarded: jest.fn().mockResolvedValue(null),
  };
  const processedEventRepo = {
    insertIfNew: jest.fn(),
    findByEventId: jest.fn().mockResolvedValue(null),
  };
  const webhookPublisher = {
    publishEvaluationResult: jest.fn().mockResolvedValue(undefined),
  };

  const service = new SimplificaLateResultGuardService(
    checkpointRepo as any,
    commercialCheckRepo as any,
    callbackRepo as any,
    processedEventRepo as any,
    webhookPublisher as any,
  );

  return {
    service,
    checkpointRepo,
    commercialCheckRepo,
    callbackRepo,
    processedEventRepo,
    webhookPublisher,
  };
}

/** Checkpoint compatible por defecto: activo, con la evaluación vigente. */
function makeCheckpoint(overrides: Record<string, unknown> = {}) {
  return Object.freeze({
    checkpointId: 'chk-1',
    sessionId: 'sess-1',
    actorId: 'actor-1',
    flowId: 'linea_nueva',
    flowVersion: 1,
    nodeId: 'esperando_evaluacion',
    revision: 5,
    pendingFocusId: null,
    activeEvaluationId: 'cc-1',
    status: 'active',
    textCatalogVersion: 1,
    offerCatalogSnapshot: 'v1',
    promptVersion: 1,
    schemaVersion: 1,
    createdAt: new Date('2026-07-20T00:00:00.000Z'),
    updatedAt: new Date('2026-07-20T00:00:00.000Z'),
    ...overrides,
  });
}

/** commercial_check vigente y compatible por defecto. */
function makeCommercialCheck(overrides: Record<string, unknown> = {}) {
  return {
    commercialCheckId: 'cc-1',
    sessionId: 'sess-1',
    checkType: 'rut' as const,
    subject: { rut: '12345678-9' },
    precheckJobId: 'precheck-job-1',
    status: 'completed',
    stageActual: 'linea_nueva',
    nuevoStage: null,
    result: { isEligible: true },
    flowId: 'linea_nueva',
    mode: 'habilitacion' as const,
    inputFingerprint: 'fp-1',
    attempt: 1,
    createdRevision: 4,
    replacedBy: null,
    evaluationStatus: 'completed' as const,
    businessOutcome: 'eligible',
    createdAt: new Date('2026-07-20T00:00:00.000Z'),
    updatedAt: new Date('2026-07-20T00:00:00.000Z'),
    completedAt: new Date('2026-07-20T00:05:00.000Z'),
    ...overrides,
  };
}

/** Callback durable compatible por defecto (payload de TASK-022). */
function makeCallback(overrides: Record<string, unknown> = {}) {
  return {
    callbackId: 'cb-1',
    commercialCheckId: 'cc-1',
    sessionId: 'sess-1',
    mode: 'habilitacion',
    inputFingerprint: 'fp-1',
    payload: {
      commercialCheckId: 'cc-1',
      sessionId: 'sess-1',
      mode: 'habilitacion',
      jobId: 'precheck-job-1',
      evaluationStatus: 'completed',
      businessOutcome: 'eligible',
      decision: { isEligible: true },
    },
    idempotencyKey: 'simplifica_eval_callback:cc-1',
    status: 'pending' as const,
    attempts: 0,
    nextAttemptAt: new Date('2026-07-20T00:00:00.000Z'),
    deliveredAt: null,
    createdAt: new Date('2026-07-20T00:00:00.000Z'),
    updatedAt: new Date('2026-07-20T00:00:00.000Z'),
    ...overrides,
  };
}

/** Arma el fixture "todo compatible" para las 3 dependencias cargadas. */
function wireHappyPath(
  mocks: ReturnType<typeof makeService>,
  overrides: {
    checkpoint?: Record<string, unknown>;
    commercialCheck?: Record<string, unknown>;
    callback?: Record<string, unknown>;
  } = {},
) {
  mocks.checkpointRepo.findBySessionId.mockResolvedValue(
    makeCheckpoint(overrides.checkpoint),
  );
  mocks.commercialCheckRepo.findById.mockResolvedValue(
    makeCommercialCheck(overrides.commercialCheck),
  );
  mocks.callbackRepo.findByCommercialCheckId.mockResolvedValue(
    makeCallback(overrides.callback),
  );
  mocks.processedEventRepo.insertIfNew.mockImplementation((input: any) =>
    Promise.resolve({
      outcome: 'inserted',
      row: { ...input, processedAt: new Date() },
    }),
  );
}

describe('SimplificaLateResultGuardService', () => {
  describe('camino feliz — las 6 validaciones pasan', () => {
    it('applied=true, callback delivered una vez, evento registrado en el ledger', async () => {
      const mocks = makeService();
      wireHappyPath(mocks);

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toEqual({ applied: true, eventId: 'eval_result:cc-1' });
      expect(mocks.checkpointRepo.findBySessionId).toHaveBeenCalledWith(
        'sess-1',
      );
      expect(mocks.processedEventRepo.insertIfNew).toHaveBeenCalledWith({
        eventId: 'eval_result:cc-1',
        sessionId: 'sess-1',
        commercialCheckId: 'cc-1',
        outcome: 'applied',
        reason: null,
      });
      expect(mocks.callbackRepo.markDelivered).toHaveBeenCalledTimes(1);
      expect(mocks.callbackRepo.markDelivered).toHaveBeenCalledWith('cb-1');
      expect(mocks.callbackRepo.markDiscarded).not.toHaveBeenCalled();
      expect(
        mocks.webhookPublisher.publishEvaluationResult,
      ).toHaveBeenCalledWith({
        eventId: 'eval_result:cc-1',
        payload: makeCallback().payload,
      });
      // Ningún camino de este guard escribe el checkpoint.
      expect(
        mocks.checkpointRepo.updateWithExpectedRevision,
      ).not.toHaveBeenCalled();
      expect(mocks.checkpointRepo.markTerminal).not.toHaveBeenCalled();
    });

    it('acepta directamente la fila de callback ya cargada (sin ir a buscarla)', async () => {
      const mocks = makeService();
      mocks.checkpointRepo.findBySessionId.mockResolvedValue(makeCheckpoint());
      mocks.commercialCheckRepo.findById.mockResolvedValue(
        makeCommercialCheck(),
      );
      mocks.processedEventRepo.insertIfNew.mockResolvedValue({
        outcome: 'inserted',
        row: {},
      });

      const result = await mocks.service.handleCallback(makeCallback());

      expect(result.applied).toBe(true);
      expect(mocks.callbackRepo.findByCommercialCheckId).not.toHaveBeenCalled();
    });

    it('ante fallo HTTP no marca delivered ni registra el ledger', async () => {
      const mocks = makeService();
      wireHappyPath(mocks);
      mocks.webhookPublisher.publishEvaluationResult.mockRejectedValue(
        new Error('webhook unavailable'),
      );

      await expect(mocks.service.handleCallback('cc-1')).rejects.toThrow(
        'webhook unavailable',
      );

      expect(mocks.callbackRepo.markDelivered).not.toHaveBeenCalled();
      expect(mocks.processedEventRepo.insertIfNew).not.toHaveBeenCalled();
    });
  });

  describe('validación 1 — SESSION_MISMATCH', () => {
    it('el callback no pertenece al hilo -> descartado, checkpoint intacto', async () => {
      const mocks = makeService();
      wireHappyPath(mocks, { callback: { sessionId: 'sess-OTRO-HILO' } });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toEqual({
        applied: false,
        reason: 'SESSION_MISMATCH',
        eventId: 'eval_result:cc-1',
      });
      expect(mocks.callbackRepo.markDiscarded).toHaveBeenCalledWith('cb-1');
      expect(mocks.callbackRepo.markDelivered).not.toHaveBeenCalled();
      expect(
        mocks.checkpointRepo.updateWithExpectedRevision,
      ).not.toHaveBeenCalled();
      expect(mocks.checkpointRepo.markTerminal).not.toHaveBeenCalled();
      expect(mocks.processedEventRepo.insertIfNew).toHaveBeenCalledWith(
        expect.objectContaining({
          outcome: 'discarded',
          reason: 'SESSION_MISMATCH',
        }),
      );
    });
  });

  describe('validación 2 — NOT_ACTIVE_EVALUATION', () => {
    it('no coincide con activeEvaluationId del checkpoint -> descartado, checkpoint intacto', async () => {
      const mocks = makeService();
      wireHappyPath(mocks, {
        checkpoint: { activeEvaluationId: 'cc-OTRA-EVALUACION' },
      });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toEqual({
        applied: false,
        reason: 'NOT_ACTIVE_EVALUATION',
        eventId: 'eval_result:cc-1',
      });
      expect(mocks.callbackRepo.markDiscarded).toHaveBeenCalledWith('cb-1');
      expect(mocks.callbackRepo.markDelivered).not.toHaveBeenCalled();
      expect(
        mocks.checkpointRepo.updateWithExpectedRevision,
      ).not.toHaveBeenCalled();
    });

    it('checkpoint sin ninguna evaluación activa (activeEvaluationId null) -> descartado', async () => {
      const mocks = makeService();
      wireHappyPath(mocks, { checkpoint: { activeEvaluationId: null } });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toMatchObject({ reason: 'NOT_ACTIVE_EVALUATION' });
    });
  });

  describe('validación 3 — FINGERPRINT_MISMATCH', () => {
    it('el fingerprint del callback no es el esperado -> descartado, checkpoint intacto', async () => {
      const mocks = makeService();
      wireHappyPath(mocks, { callback: { inputFingerprint: 'fp-VIEJO' } });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toEqual({
        applied: false,
        reason: 'FINGERPRINT_MISMATCH',
        eventId: 'eval_result:cc-1',
      });
      expect(mocks.callbackRepo.markDiscarded).toHaveBeenCalledWith('cb-1');
      expect(
        mocks.checkpointRepo.updateWithExpectedRevision,
      ).not.toHaveBeenCalled();
    });

    it('fingerprint ausente en cualquiera de los dos lados -> descartado (nunca se compara null con null)', async () => {
      const mocks = makeService();
      wireHappyPath(mocks, {
        callback: { inputFingerprint: null },
        commercialCheck: { inputFingerprint: null },
      });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toMatchObject({ reason: 'FINGERPRINT_MISMATCH' });
    });
  });

  describe('validación 4 — SUPERSEDED (AC2)', () => {
    it('evaluation_status = superseded -> descartado, checkpoint NUNCA se toca', async () => {
      const mocks = makeService();
      const checkpointRow = makeCheckpoint();
      mocks.checkpointRepo.findBySessionId.mockResolvedValue(checkpointRow);
      mocks.commercialCheckRepo.findById.mockResolvedValue(
        makeCommercialCheck({
          evaluationStatus: 'superseded',
          replacedBy: 'cc-2',
        }),
      );
      mocks.callbackRepo.findByCommercialCheckId.mockResolvedValue(
        makeCallback(),
      );
      mocks.processedEventRepo.insertIfNew.mockResolvedValue({
        outcome: 'inserted',
        row: {},
      });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toEqual({
        applied: false,
        reason: 'SUPERSEDED',
        eventId: 'eval_result:cc-1',
      });
      // AC2: el checkpoint devuelto por el repositorio no fue mutado por el
      // guard (el mock está congelado con Object.freeze — cualquier
      // asignación directa habría lanzado en modo estricto).
      expect(checkpointRow).toEqual(makeCheckpoint());
      expect(
        mocks.checkpointRepo.updateWithExpectedRevision,
      ).not.toHaveBeenCalled();
      expect(mocks.checkpointRepo.markTerminal).not.toHaveBeenCalled();
      expect(mocks.callbackRepo.markDelivered).not.toHaveBeenCalled();
      expect(mocks.callbackRepo.markDiscarded).toHaveBeenCalledWith('cb-1');
    });

    it('replacedBy fijado sin evaluation_status=superseded todavía -> igual descartado', async () => {
      const mocks = makeService();
      wireHappyPath(mocks, {
        commercialCheck: { replacedBy: 'cc-2' },
      });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toMatchObject({ reason: 'SUPERSEDED' });
    });
  });

  describe('validación 5 — INCOMPATIBLE_NODE', () => {
    it('checkpoint en estado terminal -> el nodo actual no espera este resultado, checkpoint intacto', async () => {
      const mocks = makeService();
      wireHappyPath(mocks, { checkpoint: { status: 'completed' } });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toEqual({
        applied: false,
        reason: 'INCOMPATIBLE_NODE',
        eventId: 'eval_result:cc-1',
      });
      expect(mocks.callbackRepo.markDiscarded).toHaveBeenCalledWith('cb-1');
      expect(
        mocks.checkpointRepo.updateWithExpectedRevision,
      ).not.toHaveBeenCalled();
    });

    it.each([
      'completed',
      'not_eligible',
      'handed_off',
      'abandoned',
      'cancelled',
      'out_of_scope',
      'technical_failure',
    ])('estado terminal %s siempre es incompatible', async (status) => {
      const mocks = makeService();
      wireHappyPath(mocks, { checkpoint: { status } });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toMatchObject({ reason: 'INCOMPATIBLE_NODE' });
    });
  });

  describe('validación 6 — ALREADY_PROCESSED (AC3, duplicado)', () => {
    it('el eventId ya fue procesado -> descartado sin reaplicar ningún efecto', async () => {
      const mocks = makeService();
      wireHappyPath(mocks);
      mocks.processedEventRepo.insertIfNew.mockResolvedValue({
        outcome: 'duplicate',
      });

      const result = await mocks.service.handleCallback('cc-1');

      expect(result).toEqual({
        applied: false,
        reason: 'ALREADY_PROCESSED',
        eventId: 'eval_result:cc-1',
      });
      expect(mocks.callbackRepo.markDelivered).not.toHaveBeenCalled();
      expect(mocks.callbackRepo.markDiscarded).not.toHaveBeenCalled();
      expect(
        mocks.checkpointRepo.updateWithExpectedRevision,
      ).not.toHaveBeenCalled();
    });

    it('AC3: procesar el mismo callback dos veces aplica el efecto a lo sumo una vez', async () => {
      const mocks = makeService();
      wireHappyPath(mocks);

      // Primera llamada: eventId nuevo -> se aplica.
      mocks.processedEventRepo.insertIfNew.mockResolvedValueOnce({
        outcome: 'inserted',
        row: {},
      });
      const first = await mocks.service.handleCallback('cc-1');

      // Segunda llamada (mismo commercialCheckId -> mismo eventId
      // determinístico): el ledger ya lo tiene -> duplicate.
      mocks.processedEventRepo.insertIfNew.mockResolvedValueOnce({
        outcome: 'duplicate',
      });
      const second = await mocks.service.handleCallback('cc-1');

      expect(first).toEqual({ applied: true, eventId: 'eval_result:cc-1' });
      expect(second).toEqual({
        applied: false,
        reason: 'ALREADY_PROCESSED',
        eventId: 'eval_result:cc-1',
      });
      // El efecto de negocio (entregar el callback) ocurrió UNA sola vez.
      expect(mocks.callbackRepo.markDelivered).toHaveBeenCalledTimes(1);
      expect(mocks.callbackRepo.markDiscarded).not.toHaveBeenCalled();
    });

    it('AC3 (post migración 20260728030000): dos descartes con el mismo eventId se auditan los dos, ninguno bloquea al otro', async () => {
      // El índice único parcial solo cubre outcome='applied' — un descarte
      // NUNCA conflictúa en el ledger, a propósito: así un descarte tardío
      // jamás puede bloquear el registro de una entrega genuina que esté en
      // curso al mismo tiempo (condición de carrera confirmada en vivo
      // 2026-07-28, ver docstring de la migración).
      const mocks = makeService();
      wireHappyPath(mocks, {
        commercialCheck: { evaluationStatus: 'superseded', replacedBy: 'cc-2' },
      });
      mocks.processedEventRepo.insertIfNew.mockResolvedValue({
        outcome: 'inserted',
        row: {},
      });

      const first = await mocks.service.handleCallback('cc-1');
      const second = await mocks.service.handleCallback('cc-1');

      expect(first).toMatchObject({ applied: false, reason: 'SUPERSEDED' });
      expect(second).toMatchObject({ applied: false, reason: 'SUPERSEDED' });
      expect(mocks.processedEventRepo.insertIfNew).toHaveBeenCalledTimes(2);
      // markDiscarded se llama en los dos intentos — su propia guarda a
      // nivel de fila (status NOT IN ('delivered','dead_letter')) es la que
      // hace el segundo un no-op en BD, no una decisión tomada acá.
      expect(mocks.callbackRepo.markDiscarded).toHaveBeenCalledTimes(2);
    });
  });

  describe('invariantes operacionales (no son parte de las 6 razones de negocio)', () => {
    it('sin callback durable para el commercialCheckId -> NOT_FOUND', async () => {
      const mocks = makeService();
      mocks.callbackRepo.findByCommercialCheckId.mockResolvedValue(null);

      await expect(
        mocks.service.handleCallback('cc-inexistente'),
      ).rejects.toThrow(SimplificaDomainException);
      expect(mocks.commercialCheckRepo.findById).not.toHaveBeenCalled();
    });

    it('sin commercial_check para el callback -> NOT_FOUND', async () => {
      const mocks = makeService();
      mocks.callbackRepo.findByCommercialCheckId.mockResolvedValue(
        makeCallback(),
      );
      mocks.commercialCheckRepo.findById.mockResolvedValue(null);

      await expect(mocks.service.handleCallback('cc-1')).rejects.toThrow(
        SimplificaDomainException,
      );
      expect(mocks.checkpointRepo.findBySessionId).not.toHaveBeenCalled();
    });

    it('sin checkpoint para el sessionId canónico -> NOT_FOUND', async () => {
      const mocks = makeService();
      mocks.callbackRepo.findByCommercialCheckId.mockResolvedValue(
        makeCallback(),
      );
      mocks.commercialCheckRepo.findById.mockResolvedValue(
        makeCommercialCheck(),
      );
      mocks.checkpointRepo.findBySessionId.mockResolvedValue(null);

      await expect(mocks.service.handleCallback('cc-1')).rejects.toThrow(
        SimplificaDomainException,
      );
      expect(mocks.processedEventRepo.insertIfNew).not.toHaveBeenCalled();
    });
  });
});
