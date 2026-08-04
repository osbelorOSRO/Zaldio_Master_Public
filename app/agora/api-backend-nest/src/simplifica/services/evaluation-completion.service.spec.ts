import { SimplificaEvaluationCompletionService } from './evaluation-completion.service';
import { PrecheckTechnicalError } from '../precheck/precheck.errors';

function makeService() {
  const repo = {
    findById: jest.fn(),
    completeWithDecision: jest.fn(),
    markTimedOut: jest.fn(),
    markFailed: jest.fn(),
  };
  const callbackRepo = {
    enqueueCallback: jest.fn().mockResolvedValue({
      outcome: 'inserted',
      row: { callbackId: 'cb-1' },
    }),
    findByCommercialCheckId: jest.fn(),
  };
  const bootstrapRepo = {
    findThreadBySessionId: jest.fn().mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-canonical-1',
      objectType: 'WHATSAPP',
      sourceChannel: 'WHATSAPP',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    }),
  };
  const checkpointRepo = {
    findBySessionId: jest.fn().mockResolvedValue({
      sessionId: 'sess-1',
      actorId: 'actor-checkpoint-1',
    }),
    clearInputGate: jest.fn().mockResolvedValue(undefined),
  };
  const precheckClient = {
    getDecision: jest.fn(),
  };
  const lateResultGuard = {
    handleCallback: jest.fn().mockResolvedValue(undefined),
  };
  const callbackRetryService = {
    scheduleRetry: jest.fn().mockResolvedValue(undefined),
  };
  const contactService = {
    applySubscriberInfoIfRutMissing: jest.fn().mockResolvedValue(undefined),
  };

  const service = new SimplificaEvaluationCompletionService(
    repo as any,
    callbackRepo as any,
    bootstrapRepo as any,
    checkpointRepo as any,
    precheckClient as any,
    lateResultGuard as any,
    callbackRetryService as any,
    contactService as any,
  );
  return {
    service,
    repo,
    callbackRepo,
    bootstrapRepo,
    checkpointRepo,
    precheckClient,
    lateResultGuard,
    contactService,
    callbackRetryService,
  };
}

const baseRow = {
  commercialCheckId: 'cc-1',
  sessionId: 'sess-1',
  checkType: 'rut' as const,
  subject: { rut: '12345678-9', lines: [] },
  precheckJobId: 'precheck-job-1',
  status: 'queued',
  stageActual: 'linea_nueva',
  nuevoStage: null,
  result: null,
  flowId: 'linea_nueva',
  mode: 'habilitacion' as const,
  inputFingerprint: 'fp-1',
  attempt: 1,
  createdRevision: 0,
  replacedBy: null,
  evaluationStatus: 'queued' as const,
  businessOutcome: null,
  createdAt: new Date('2026-07-20T00:00:00.000Z'),
  updatedAt: new Date('2026-07-20T00:00:00.000Z'),
  completedAt: null,
};

describe('SimplificaEvaluationCompletionService', () => {
  describe('completeWithDecision', () => {
    it('trae la decisión real, deriva business_outcome, persiste y asegura el callback', async () => {
      const { service, repo, precheckClient, callbackRepo, lateResultGuard } =
        makeService();
      precheckClient.getDecision.mockResolvedValue({
        mode: 'habilitacion',
        jobId: 'precheck-job-1',
        decision: { isEligible: true },
      });
      repo.completeWithDecision.mockResolvedValue({
        ...baseRow,
        evaluationStatus: 'completed',
        businessOutcome: 'eligible',
        result: { decision: { isEligible: true } },
      });

      const result = await service.completeWithDecision(
        'cc-1',
        'precheck-job-1',
        'habilitacion',
      );

      expect(precheckClient.getDecision).toHaveBeenCalledWith(
        'precheck-job-1',
        'habilitacion',
      );
      expect(repo.completeWithDecision).toHaveBeenCalledWith('cc-1', {
        result: {
          mode: 'habilitacion',
          jobId: 'precheck-job-1',
          decision: { isEligible: true },
        },
        businessOutcome: 'eligible',
      });
      expect(callbackRepo.enqueueCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          commercialCheckId: 'cc-1',
          idempotencyKey: 'simplifica_eval_callback:cc-1',
          payload: expect.objectContaining({
            actorId: 'actor-checkpoint-1',
            channel: 'WHATSAPP',
          }),
        }),
      );
      // Entrega inmediata: no espera el próximo tick del reconciliador.
      expect(lateResultGuard.handleCallback).toHaveBeenCalledWith('cc-1');
      expect(result).toEqual({ businessOutcome: 'eligible' });
    });

    it('deja propagar un error de getDecision que NO es PrecheckTechnicalError (el llamador decide el reintento)', async () => {
      const { service, precheckClient } = makeService();
      precheckClient.getDecision.mockRejectedValue(new Error('boom'));

      await expect(
        service.completeWithDecision('cc-1', 'precheck-job-1', 'habilitacion'),
      ).rejects.toThrow('boom');
    });

    it('PrecheckTechnicalError de getDecision (job "completed" con result.error, ej. line_data_timeout) se trata como falla técnica en vez de propagar sin manejar', async () => {
      // Bug encontrado en vivo 2026-07-31: precheck-service puede marcar un
      // job "completed" mientras su contenido es una falla técnica —
      // GET /decisions responde 4xx, el gateway nunca lo reintenta
      // (PrecheckTechnicalError code BAD_RESPONSE). Antes esto se dejaba
      // propagar sin manejar: el webhook receiver respondía 500 al push de
      // precheck-service, que reintentaba el mismo push para siempre porque
      // el job nunca vuelve a cambiar de estado.
      const { service, repo, precheckClient, callbackRepo } = makeService();
      precheckClient.getDecision.mockRejectedValue(
        new PrecheckTechnicalError(
          'BAD_RESPONSE',
          'precheck respondió 422 en decisions',
          { httpStatus: 422 },
        ),
      );
      repo.markFailed.mockResolvedValue({
        ...baseRow,
        evaluationStatus: 'failed',
        businessOutcome: null,
      });

      const result = await service.completeWithDecision(
        'cc-1',
        'precheck-job-1',
        'habilitacion',
      );

      expect(repo.markFailed).toHaveBeenCalledWith('cc-1');
      expect(callbackRepo.enqueueCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            evaluationStatus: 'failed',
            businessOutcome: null,
          }),
        }),
      );
      expect(result).toEqual({ businessOutcome: null });
    });

    // Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
    // (2026-08-01): subscriber NUNCA debe guardarse en `result` — ese campo
    // es lo que ensureCallback reenvía tal cual a SIMPLIFICA
    // (`decision: row.result`), y SIMPLIFICA no debe recibir datos de
    // contacto del cliente.
    it('subscriber nunca se guarda en result ni se manda a SIMPLIFICA — solo va al contactService', async () => {
      const { service, repo, precheckClient, contactService } = makeService();
      const subscriber = {
        hasData: true,
        dataStatus: 'data_available',
        hasName: true,
        hasLastName: true,
        hasFullName: true,
        hasUsableIdentity: true,
        name: 'Juan',
        lastName: 'Pérez',
        fullName: 'Juan Pérez',
        documentNumber: '12345678-9',
        customerRut: '12345678-9',
        email: 'juan@example.com',
        address: 'Av. Siempre Viva 123',
        commune: 'Providencia',
        region: 'Metropolitana',
      };
      precheckClient.getDecision.mockResolvedValue({
        mode: 'habilitacion',
        jobId: 'precheck-job-1',
        decision: { isEligible: true },
        subscriber,
      });
      repo.completeWithDecision.mockResolvedValue({
        ...baseRow,
        evaluationStatus: 'completed',
        businessOutcome: 'eligible',
      });

      await service.completeWithDecision(
        'cc-1',
        'precheck-job-1',
        'habilitacion',
      );

      expect(repo.completeWithDecision).toHaveBeenCalledWith('cc-1', {
        result: {
          mode: 'habilitacion',
          jobId: 'precheck-job-1',
          decision: { isEligible: true },
        },
        businessOutcome: 'eligible',
      });
      expect(
        contactService.applySubscriberInfoIfRutMissing,
      ).toHaveBeenCalledWith(expect.objectContaining({ rut: '12345678-9' }));
    });
  });

  describe('completeTechnical', () => {
    it("kind='timed_out' -> markTimedOut + ensureCallback", async () => {
      const { service, repo, callbackRepo } = makeService();
      repo.markTimedOut.mockResolvedValue({
        ...baseRow,
        evaluationStatus: 'timed_out',
        businessOutcome: null,
      });

      await service.completeTechnical(
        'cc-1',
        'precheck-job-1',
        'habilitacion',
        'timed_out',
      );

      expect(repo.markTimedOut).toHaveBeenCalledWith('cc-1');
      expect(callbackRepo.enqueueCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            evaluationStatus: 'timed_out',
            businessOutcome: null,
          }),
        }),
      );
    });

    it("kind='failed' -> markFailed + ensureCallback", async () => {
      const { service, repo } = makeService();
      repo.markFailed.mockResolvedValue({
        ...baseRow,
        evaluationStatus: 'failed',
        businessOutcome: null,
      });

      await service.completeTechnical(
        'cc-1',
        'precheck-job-1',
        'habilitacion',
        'failed',
      );

      expect(repo.markFailed).toHaveBeenCalledWith('cc-1');
    });
  });

  describe('ensureCallback', () => {
    it('no crea callback si el hilo canónico no tiene sourceChannel', async () => {
      const { service, bootstrapRepo, callbackRepo } = makeService();
      bootstrapRepo.findThreadBySessionId.mockResolvedValue({
        sessionId: 'sess-1',
        actorExternalId: 'actor-canonical-1',
        sourceChannel: null,
        threadStatus: 'OPEN',
        attentionMode: 'SIMPLIFICA',
      });

      await expect(
        service.ensureCallback(
          {
            ...baseRow,
            evaluationStatus: 'completed',
            businessOutcome: 'eligible',
          },
          'habilitacion',
          'precheck-job-1',
          null,
        ),
      ).rejects.toThrow('canonical source channel missing');
      expect(callbackRepo.enqueueCallback).not.toHaveBeenCalled();
    });

    it('estados terminales sin resultado (cancelled/superseded) no generan callback', async () => {
      const { service, callbackRepo } = makeService();

      await service.ensureCallback(
        { ...baseRow, evaluationStatus: 'superseded' },
        'habilitacion',
        'precheck-job-1',
        null,
      );

      expect(callbackRepo.enqueueCallback).not.toHaveBeenCalled();
    });

    it('corrección 2026-08-01: libera el gate de entrada del checkpoint al llegar a un estado terminal con resultado', async () => {
      const { service, checkpointRepo } = makeService();

      await service.ensureCallback(
        {
          ...baseRow,
          evaluationStatus: 'completed',
          businessOutcome: 'eligible',
        },
        'habilitacion',
        'precheck-job-1',
        null,
      );

      expect(checkpointRepo.clearInputGate).toHaveBeenCalledWith('sess-1');
    });

    it('corrección 2026-08-01: NO libera el gate para un estado no elegible a callback (cancelled/superseded) — no hay evaluación terminal real que cerrar', async () => {
      const { service, checkpointRepo } = makeService();

      await service.ensureCallback(
        { ...baseRow, evaluationStatus: 'superseded' },
        'habilitacion',
        'precheck-job-1',
        null,
      );

      expect(checkpointRepo.clearInputGate).not.toHaveBeenCalled();
    });

    it('el segundo intento de asegurar el callback es un no-op reportado por el repositorio (ON CONFLICT DO NOTHING), y no rompe si falla la entrega inmediata', async () => {
      const { service, callbackRepo, lateResultGuard } = makeService();
      callbackRepo.enqueueCallback.mockResolvedValue({
        outcome: 'already_exists',
      });
      callbackRepo.findByCommercialCheckId.mockResolvedValue({
        callbackId: 'cb-1',
      });
      lateResultGuard.handleCallback.mockRejectedValue(
        new Error('SIMPLIFICA caído'),
      );

      const row = {
        ...baseRow,
        evaluationStatus: 'completed' as const,
        businessOutcome: 'eligible',
      };
      await service.ensureCallback(row, 'habilitacion', 'precheck-job-1', null);
      await service.ensureCallback(row, 'habilitacion', 'precheck-job-1', null);

      // Ambas llamadas se resuelven vía el mismo idempotency_key — el
      // repositorio (probado en evaluation-callback.repository.spec.ts) es
      // quien garantiza que solo una fila exista en BD.
      expect(callbackRepo.enqueueCallback).toHaveBeenCalledTimes(2);
      expect(callbackRepo.enqueueCallback).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          idempotencyKey: 'simplifica_eval_callback:cc-1',
        }),
      );
      expect(callbackRepo.enqueueCallback).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          idempotencyKey: 'simplifica_eval_callback:cc-1',
        }),
      );
    });

    it('un fallo en la entrega inmediata nunca tumba ensureCallback — agenda su reintento por evento en vez de esperar un barrido', async () => {
      const { service, callbackRepo, lateResultGuard, callbackRetryService } =
        makeService();
      lateResultGuard.handleCallback.mockRejectedValue(
        new Error('SIMPLIFICA caído'),
      );

      const row = {
        ...baseRow,
        evaluationStatus: 'completed' as const,
        businessOutcome: 'eligible',
      };
      await expect(
        service.ensureCallback(row, 'habilitacion', 'precheck-job-1', null),
      ).resolves.toBeUndefined();

      expect(callbackRepo.enqueueCallback).toHaveBeenCalledTimes(1);
      expect(callbackRetryService.scheduleRetry).toHaveBeenCalledWith('cb-1');
    });

    it('si la entrega inmediata sí funciona, no agenda ningún reintento', async () => {
      const { service, lateResultGuard, callbackRetryService } = makeService();
      lateResultGuard.handleCallback.mockResolvedValue(undefined);

      const row = {
        ...baseRow,
        evaluationStatus: 'completed' as const,
        businessOutcome: 'eligible',
      };
      await service.ensureCallback(row, 'habilitacion', 'precheck-job-1', null);

      expect(callbackRetryService.scheduleRetry).not.toHaveBeenCalled();
    });

    // Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
    // (2026-08-01): el enriquecimiento de contacto se dispara desde acá
    // (único punto compartido, mismo criterio que el gate de entrada) —
    // nunca en completeTechnical, que nunca tiene subscriber.
    describe('enriquecimiento de contacto desde retrieveSubscriber', () => {
      const subscriber = {
        hasData: true,
        dataStatus: 'data_available',
        hasName: true,
        hasLastName: true,
        hasFullName: true,
        hasUsableIdentity: true,
        name: 'Juan',
        lastName: 'Pérez',
        fullName: 'Juan Pérez',
        documentNumber: '12345678-9',
        customerRut: '12345678-9',
        email: 'juan@example.com',
        address: 'Av. Siempre Viva 123',
        commune: 'Providencia',
        region: 'Metropolitana',
      };

      it('con identidad usable, llama al contactService con los datos reales y nota "RUT evaluado" para checkType=rut', async () => {
        const { service, contactService } = makeService();

        await service.ensureCallback(
          {
            ...baseRow,
            checkType: 'rut',
            evaluationStatus: 'completed',
            businessOutcome: 'eligible',
          },
          'habilitacion',
          'precheck-job-1',
          subscriber as any,
        );

        expect(
          contactService.applySubscriberInfoIfRutMissing,
        ).toHaveBeenCalledWith({
          actorExternalId: 'actor-canonical-1',
          objectType: 'WHATSAPP',
          displayName: 'Juan Pérez',
          firstName: 'Juan',
          lastName: 'Pérez',
          rut: '12345678-9',
          address: 'Av. Siempre Viva 123',
          comuna: 'Providencia',
          region: 'Metropolitana',
          email: 'juan@example.com',
          note: 'RUT evaluado',
        });
      });

      it('con checkType=lineas, la nota es "RUT y líneas evaluadas"', async () => {
        const { service, contactService } = makeService();

        await service.ensureCallback(
          {
            ...baseRow,
            checkType: 'lineas',
            evaluationStatus: 'completed',
            businessOutcome: 'eligible',
          },
          'portabilidad',
          'precheck-job-1',
          subscriber as any,
        );

        expect(
          contactService.applySubscriberInfoIfRutMissing,
        ).toHaveBeenCalledWith(
          expect.objectContaining({ note: 'RUT y líneas evaluadas' }),
        );
      });

      it('sin subscriber (completeTechnical), no llama al contactService', async () => {
        const { service, contactService } = makeService();

        await service.ensureCallback(
          { ...baseRow, evaluationStatus: 'failed', businessOutcome: null },
          'habilitacion',
          'precheck-job-1',
          null,
        );

        expect(
          contactService.applySubscriberInfoIfRutMissing,
        ).not.toHaveBeenCalled();
      });

      it('sin identidad usable (RUT no encontrado en APIX), no llama al contactService', async () => {
        const { service, contactService } = makeService();

        await service.ensureCallback(
          {
            ...baseRow,
            evaluationStatus: 'completed',
            businessOutcome: 'not_eligible',
          },
          'habilitacion',
          'precheck-job-1',
          { ...subscriber, hasUsableIdentity: false, customerRut: null } as any,
        );

        expect(
          contactService.applySubscriberInfoIfRutMissing,
        ).not.toHaveBeenCalled();
      });

      it('un fallo al enriquecer el contacto no rompe el callback hacia SIMPLIFICA', async () => {
        const { service, contactService, callbackRepo } = makeService();
        contactService.applySubscriberInfoIfRutMissing.mockRejectedValue(
          new Error('db down'),
        );

        await expect(
          service.ensureCallback(
            {
              ...baseRow,
              evaluationStatus: 'completed',
              businessOutcome: 'eligible',
            },
            'habilitacion',
            'precheck-job-1',
            subscriber as any,
          ),
        ).resolves.toBeUndefined();

        expect(callbackRepo.enqueueCallback).toHaveBeenCalledTimes(1);
      });
    });
  });
});
