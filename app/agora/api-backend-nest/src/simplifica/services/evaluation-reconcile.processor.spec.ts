jest.mock('../../shared/otel-bullmq', () => ({
  withJobSpan: jest.fn((_carrier: unknown, _name: string, fn: () => unknown) =>
    fn(),
  ),
}));

import { SimplificaEvaluationReconcileProcessor } from './evaluation-reconcile.processor';
import {
  SIMPLIFICA_EVALUATION_RETRY_JOB_NAME,
  SIMPLIFICA_CALLBACK_RETRY_JOB_NAME,
  SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
  EVALUATION_DEADLINE_PROCESSING_GRACE_MS,
  EVALUATION_DEADLINE_PER_TURN_MS,
} from '../constants/reconcile.constants';

function makeProcessor(configOverrides: Record<string, unknown> = {}) {
  const commercialCheckRepo = {
    findStaleActiveEvaluations: jest.fn().mockResolvedValue([]),
    findById: jest.fn(),
  };
  const callbackRepo = {
    findDueCallbacks: jest.fn().mockResolvedValue([]),
    findByCommercialCheckId: jest.fn(),
  };
  const evaluationRequestService = {
    resumeRequestedEvaluation: jest.fn(),
  };
  const lateResultGuard = {
    handleCallback: jest.fn(),
  };
  const completion = {
    completeTechnical: jest.fn(),
    completeWithDecision: jest.fn(),
  };
  const callbackRetryService = {
    scheduleRetry: jest.fn(),
  };
  const config = {
    get: jest.fn((key: string) => configOverrides[key]),
  };
  const precheckClient = {
    getStatus: jest.fn(),
  };
  const recoveryQueue = {
    add: jest.fn(),
  };

  const processor = new SimplificaEvaluationReconcileProcessor(
    commercialCheckRepo as any,
    callbackRepo as any,
    evaluationRequestService as any,
    lateResultGuard as any,
    completion as any,
    callbackRetryService as any,
    config as any,
    precheckClient as any,
    recoveryQueue as any,
  );

  return {
    processor,
    commercialCheckRepo,
    callbackRepo,
    evaluationRequestService,
    lateResultGuard,
    completion,
    callbackRetryService,
    config,
    precheckClient,
    recoveryQueue,
  };
}

const staleRequestedRow = {
  commercialCheckId: 'cc-requested',
  sessionId: 'sess-1',
  mode: 'habilitacion' as const,
  precheckJobId: null,
  evaluationStatus: 'requested' as const,
  subject: { rut: '12345678-9' },
};

const staleQueuedRow = {
  commercialCheckId: 'cc-queued',
  sessionId: 'sess-1',
  mode: 'portabilidad' as const,
  precheckJobId: 'precheck-job-1',
  evaluationStatus: 'processing' as const,
  subject: {
    rut: '12345678-9',
    lines: [{ number: '912345678', type: 'postpago' }],
  },
};

const dueCallbackRow = {
  callbackId: 'cb-1',
  commercialCheckId: 'cc-1',
  sessionId: 'sess-1',
  mode: 'habilitacion',
  status: 'pending' as const,
  attempts: 0,
};

describe('SimplificaEvaluationReconcileProcessor', () => {
  describe('sweep único de arranque (onApplicationBootstrap / runStartupSweep) — NO un timer', () => {
    it('no registra ningún scheduler repetible', () => {
      const { processor } = makeProcessor();
      // Contrato negativo: la clase NO debe exponer onModuleInit ni
      // upsertJobScheduler — el único gancho de arranque es
      // onApplicationBootstrap, y corre una sola vez.
      expect((processor as any).onModuleInit).toBeUndefined();
    });

    it('evaluación stale SIN precheckJobId -> resumeRequestedEvaluation', async () => {
      const { processor, commercialCheckRepo, evaluationRequestService } =
        makeProcessor();
      commercialCheckRepo.findStaleActiveEvaluations.mockResolvedValue([
        staleRequestedRow,
      ]);

      const result = await processor.runStartupSweep();

      expect(
        evaluationRequestService.resumeRequestedEvaluation,
      ).toHaveBeenCalledWith(staleRequestedRow);
      expect(result.evaluations).toEqual({
        scanned: 1,
        recovered: 1,
        errors: 0,
      });
    });

    it('evaluación stale CON precheckJobId ya persistido -> no hace nada (el push de precheck la cubre solo)', async () => {
      const { processor, commercialCheckRepo, evaluationRequestService } =
        makeProcessor();
      commercialCheckRepo.findStaleActiveEvaluations.mockResolvedValue([
        staleQueuedRow,
      ]);

      const result = await processor.runStartupSweep();

      expect(
        evaluationRequestService.resumeRequestedEvaluation,
      ).not.toHaveBeenCalled();
      expect(result.evaluations).toEqual({
        scanned: 1,
        recovered: 0,
        errors: 0,
      });
    });

    it('un error en una fila no detiene el sweep — sigue con las demás y cuenta el error', async () => {
      const { processor, commercialCheckRepo, evaluationRequestService } =
        makeProcessor();
      commercialCheckRepo.findStaleActiveEvaluations.mockResolvedValue([
        staleRequestedRow,
        { ...staleRequestedRow, commercialCheckId: 'cc-requested-2' },
      ]);
      evaluationRequestService.resumeRequestedEvaluation.mockRejectedValueOnce(
        new Error('precheck caído'),
      );

      const result = await processor.runStartupSweep();

      expect(result.evaluations).toEqual({
        scanned: 2,
        recovered: 1,
        errors: 1,
      });
    });

    it('consulta stale usando el batchLimit e intervalo de staleness configurados', async () => {
      const { processor, commercialCheckRepo } = makeProcessor({
        SIMPLIFICA_RECONCILE_STALE_MS: 10 * 60 * 1000,
        SIMPLIFICA_RECONCILE_BATCH_LIMIT: 25,
      });

      await processor.runStartupSweep();

      expect(
        commercialCheckRepo.findStaleActiveEvaluations,
      ).toHaveBeenCalledWith(expect.any(Date), 25);
    });

    it('callback vencido -> handleCallback (recuperado)', async () => {
      const { processor, callbackRepo, lateResultGuard, callbackRetryService } =
        makeProcessor();
      callbackRepo.findDueCallbacks.mockResolvedValue([dueCallbackRow]);

      const result = await processor.runStartupSweep();

      expect(lateResultGuard.handleCallback).toHaveBeenCalledWith(
        dueCallbackRow,
      );
      expect(callbackRetryService.scheduleRetry).not.toHaveBeenCalled();
      expect(result.callbacks).toEqual({ scanned: 1, recovered: 1, errors: 0 });
    });

    it('handleCallback falla -> agenda el siguiente intento como evento (no un próximo sweep)', async () => {
      const { processor, callbackRepo, lateResultGuard, callbackRetryService } =
        makeProcessor();
      callbackRepo.findDueCallbacks.mockResolvedValue([dueCallbackRow]);
      lateResultGuard.handleCallback.mockRejectedValue(
        new Error('checkpoint no encontrado'),
      );

      const result = await processor.runStartupSweep();

      expect(callbackRetryService.scheduleRetry).toHaveBeenCalledWith('cb-1');
      expect(result.callbacks).toEqual({ scanned: 1, recovered: 0, errors: 1 });
    });
  });

  describe('reintentos por evento — process()', () => {
    it('ignora jobs con un name distinto a los dos conocidos', async () => {
      const { processor, commercialCheckRepo, callbackRepo } = makeProcessor();

      const result = await processor.process({
        id: 'x',
        name: 'otro.job',
        data: {},
      } as any);

      expect(result).toEqual({ status: 'ignored' });
      expect(commercialCheckRepo.findById).not.toHaveBeenCalled();
      expect(callbackRepo.findByCommercialCheckId).not.toHaveBeenCalled();
    });

    describe(`${SIMPLIFICA_EVALUATION_RETRY_JOB_NAME}`, () => {
      function makeJob(overrides: Record<string, unknown> = {}) {
        return {
          name: SIMPLIFICA_EVALUATION_RETRY_JOB_NAME,
          data: { commercialCheckId: 'cc-requested' },
          attemptsMade: 0,
          opts: { attempts: 3 },
          ...overrides,
        } as any;
      }

      it('fila no encontrada -> not_found', async () => {
        const { processor, commercialCheckRepo } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(null);

        const result = await processor.process(makeJob());

        expect(result).toEqual({ status: 'not_found' });
      });

      it('ya resuelta (otro camino ya le puso jobId) -> already_resolved, no reintenta', async () => {
        const { processor, commercialCheckRepo, evaluationRequestService } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue({
          ...staleRequestedRow,
          precheckJobId: 'job-ya-existe',
        });

        const result = await processor.process(makeJob());

        expect(result).toEqual({ status: 'already_resolved' });
        expect(
          evaluationRequestService.resumeRequestedEvaluation,
        ).not.toHaveBeenCalled();
      });

      it('éxito -> recovered', async () => {
        const { processor, commercialCheckRepo, evaluationRequestService } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(staleRequestedRow);
        evaluationRequestService.resumeRequestedEvaluation.mockResolvedValue({
          jobId: 'job-new',
        });

        const result = await processor.process(makeJob());

        expect(result).toEqual({ status: 'recovered' });
      });

      it('falla, no es el último intento -> relanza el error (BullMQ reprograma)', async () => {
        const { processor, commercialCheckRepo, evaluationRequestService } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(staleRequestedRow);
        evaluationRequestService.resumeRequestedEvaluation.mockRejectedValue(
          new Error('precheck caído'),
        );

        await expect(
          processor.process(
            makeJob({ attemptsMade: 0, opts: { attempts: 3 } }),
          ),
        ).rejects.toThrow('precheck caído');
      });

      it('falla en el último intento -> cierra como falla técnica en vez de perder la fila', async () => {
        const {
          processor,
          commercialCheckRepo,
          evaluationRequestService,
          completion,
        } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(staleRequestedRow);
        evaluationRequestService.resumeRequestedEvaluation.mockRejectedValue(
          new Error('precheck caído'),
        );

        const result = await processor.process(
          makeJob({ attemptsMade: 2, opts: { attempts: 3 } }),
        );

        expect(result).toEqual({ status: 'exhausted' });
        expect(completion.completeTechnical).toHaveBeenCalledWith(
          'cc-requested',
          '',
          'habilitacion',
          'failed',
        );
      });
    });

    describe(`${SIMPLIFICA_CALLBACK_RETRY_JOB_NAME}`, () => {
      function makeJob() {
        return {
          name: SIMPLIFICA_CALLBACK_RETRY_JOB_NAME,
          data: { commercialCheckId: 'cc-1' },
        } as any;
      }

      it('callback no encontrado -> not_found', async () => {
        const { processor, callbackRepo } = makeProcessor();
        callbackRepo.findByCommercialCheckId.mockResolvedValue(null);

        const result = await processor.process(makeJob());

        expect(result).toEqual({ status: 'not_found' });
      });

      it('ya resuelto (delivered) -> already_resolved, no reintenta', async () => {
        const { processor, callbackRepo, lateResultGuard } = makeProcessor();
        callbackRepo.findByCommercialCheckId.mockResolvedValue({
          ...dueCallbackRow,
          status: 'delivered',
        });

        const result = await processor.process(makeJob());

        expect(result).toEqual({ status: 'already_resolved' });
        expect(lateResultGuard.handleCallback).not.toHaveBeenCalled();
      });

      it('ya resuelto (dead_letter) -> already_resolved, no reintenta', async () => {
        const { processor, callbackRepo, lateResultGuard } = makeProcessor();
        callbackRepo.findByCommercialCheckId.mockResolvedValue({
          ...dueCallbackRow,
          status: 'dead_letter',
        });

        const result = await processor.process(makeJob());

        expect(result).toEqual({ status: 'already_resolved' });
        expect(lateResultGuard.handleCallback).not.toHaveBeenCalled();
      });

      it('éxito -> recovered', async () => {
        const { processor, callbackRepo, lateResultGuard } = makeProcessor();
        callbackRepo.findByCommercialCheckId.mockResolvedValue(dueCallbackRow);
        lateResultGuard.handleCallback.mockResolvedValue(undefined);

        const result = await processor.process(makeJob());

        expect(lateResultGuard.handleCallback).toHaveBeenCalledWith(
          dueCallbackRow,
        );
        expect(result).toEqual({ status: 'recovered' });
      });

      it('falla -> agenda el siguiente intento vía SimplificaCallbackRetryService, sin relanzar', async () => {
        const {
          processor,
          callbackRepo,
          lateResultGuard,
          callbackRetryService,
        } = makeProcessor();
        callbackRepo.findByCommercialCheckId.mockResolvedValue(dueCallbackRow);
        lateResultGuard.handleCallback.mockRejectedValue(
          new Error('SIMPLIFICA caído'),
        );

        const result = await processor.process(makeJob());

        expect(callbackRetryService.scheduleRetry).toHaveBeenCalledWith('cb-1');
        expect(result).toEqual({ status: 'retry_scheduled' });
      });
    });

    describe(`${SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME}`, () => {
      const inFlightRow = {
        ...staleQueuedRow,
        commercialCheckId: 'cc-deadline',
        precheckJobId: 'precheck-job-deadline',
        evaluationStatus: 'processing' as const,
      };

      function makeJob(
        attempt: 1 | 2,
        overrides: Record<string, unknown> = {},
      ) {
        return {
          name: SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
          data: { commercialCheckId: 'cc-deadline', attempt },
          ...overrides,
        } as any;
      }

      it('fila no encontrada -> not_found', async () => {
        const { processor, commercialCheckRepo } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(null);

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'not_found' });
      });

      it('ya resuelta (el push normal ya llegó) -> already_resolved, ni siquiera consulta a precheck', async () => {
        const { processor, commercialCheckRepo, precheckClient } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue({
          ...inFlightRow,
          evaluationStatus: 'completed',
        });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'already_resolved' });
        expect(precheckClient.getStatus).not.toHaveBeenCalled();
      });

      it('sin precheckJobId todavía (lo cubre el reintento de creación) -> already_resolved', async () => {
        const { processor, commercialCheckRepo, precheckClient } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue({
          ...inFlightRow,
          precheckJobId: null,
        });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'already_resolved' });
        expect(precheckClient.getStatus).not.toHaveBeenCalled();
      });

      it('precheck-service inalcanzable -> falla técnica confirmada (timed_out)', async () => {
        const { processor, commercialCheckRepo, precheckClient, completion } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockRejectedValue(new Error('ECONNREFUSED'));

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'closed_unreachable' });
        expect(completion.completeTechnical).toHaveBeenCalledWith(
          'cc-deadline',
          'precheck-job-deadline',
          'portabilidad',
          'timed_out',
        );
      });

      it('precheck-service vivo, el job SÍ terminó (completed) pero el push nunca llegó -> resuelve con la decisión real, no cierra a ciegas', async () => {
        const { processor, commercialCheckRepo, precheckClient, completion } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({ status: 'completed' });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'recovered_completed' });
        expect(completion.completeWithDecision).toHaveBeenCalledWith(
          'cc-deadline',
          'precheck-job-deadline',
          'portabilidad',
        );
        expect(completion.completeTechnical).not.toHaveBeenCalled();
      });

      it('precheck-service vivo, el job terminó en error -> completeTechnical failed', async () => {
        const { processor, commercialCheckRepo, precheckClient, completion } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({ status: 'error' });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'recovered_error' });
        expect(completion.completeTechnical).toHaveBeenCalledWith(
          'cc-deadline',
          'precheck-job-deadline',
          'portabilidad',
          'failed',
        );
      });

      it('precheck-service vivo, su propio watchdog ya lo marcó timeout -> completeTechnical timed_out', async () => {
        const { processor, commercialCheckRepo, precheckClient, completion } =
          makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({ status: 'timeout' });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'recovered_timeout' });
        expect(completion.completeTechnical).toHaveBeenCalledWith(
          'cc-deadline',
          'precheck-job-deadline',
          'portabilidad',
          'timed_out',
        );
      });

      it('"processing" en attempt 1 -> una única vuelta de gracia corta, no cierra todavía', async () => {
        const {
          processor,
          commercialCheckRepo,
          precheckClient,
          completion,
          recoveryQueue,
        } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({ status: 'processing' });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'extended' });
        expect(completion.completeTechnical).not.toHaveBeenCalled();
        expect(recoveryQueue.add).toHaveBeenCalledWith(
          SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
          { commercialCheckId: 'cc-deadline', attempt: 2 },
          {
            delay: EVALUATION_DEADLINE_PROCESSING_GRACE_MS,
            jobId: 'deadline:cc-deadline:2',
          },
        );
      });

      it('"processing" en attempt 2 (ya se agotó la extensión) -> cierra como falla técnica, no vuelve a extender', async () => {
        const {
          processor,
          commercialCheckRepo,
          precheckClient,
          completion,
          recoveryQueue,
        } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({ status: 'processing' });

        const result = await processor.process(makeJob(2));

        expect(result).toEqual({ status: 'closed_after_extension' });
        expect(completion.completeTechnical).toHaveBeenCalledWith(
          'cc-deadline',
          'precheck-job-deadline',
          'portabilidad',
          'timed_out',
        );
        expect(recoveryQueue.add).not.toHaveBeenCalled();
      });

      it('"queued" con queuePosition 2 en attempt 1 -> reprograma a 2 turnos, no cierra', async () => {
        const {
          processor,
          commercialCheckRepo,
          precheckClient,
          recoveryQueue,
        } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({
          status: 'queued',
          queuePosition: 2,
        });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'extended' });
        expect(recoveryQueue.add).toHaveBeenCalledWith(
          SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
          { commercialCheckId: 'cc-deadline', attempt: 2 },
          {
            delay: 2 * EVALUATION_DEADLINE_PER_TURN_MS,
            jobId: 'deadline:cc-deadline:2',
          },
        );
      });

      it('"queued" con queuePosition 10 (cola muy larga) en attempt 1 -> tope de 3 turnos, no espera los 10', async () => {
        const {
          processor,
          commercialCheckRepo,
          precheckClient,
          recoveryQueue,
        } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({
          status: 'queued',
          queuePosition: 10,
        });

        const result = await processor.process(makeJob(1));

        expect(result).toEqual({ status: 'extended' });
        expect(recoveryQueue.add).toHaveBeenCalledWith(
          SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
          { commercialCheckId: 'cc-deadline', attempt: 2 },
          {
            delay: 3 * EVALUATION_DEADLINE_PER_TURN_MS,
            jobId: 'deadline:cc-deadline:2',
          },
        );
      });

      it('"queued" en attempt 2 (ya se agotó la extensión) -> cierra como falla técnica sin importar la posición', async () => {
        const {
          processor,
          commercialCheckRepo,
          precheckClient,
          completion,
          recoveryQueue,
        } = makeProcessor();
        commercialCheckRepo.findById.mockResolvedValue(inFlightRow);
        precheckClient.getStatus.mockResolvedValue({
          status: 'queued',
          queuePosition: 1,
        });

        const result = await processor.process(makeJob(2));

        expect(result).toEqual({ status: 'closed_after_extension' });
        expect(completion.completeTechnical).toHaveBeenCalledWith(
          'cc-deadline',
          'precheck-job-deadline',
          'portabilidad',
          'timed_out',
        );
        expect(recoveryQueue.add).not.toHaveBeenCalled();
      });
    });
  });
});
