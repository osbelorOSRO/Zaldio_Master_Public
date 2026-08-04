import { ConversationalTurnService } from './conversational-turn.service';

const mockThreadEvents = {
  listMessages: jest.fn(),
  recordThreadEvent: jest.fn(),
};
const mockThreadGateway = {
  getThreadSnapshot: jest.fn(),
  getStageTemplatePaths: jest.fn(),
  invalidateThreadCache: jest.fn(),
  notifyThreadUpsert: jest.fn(),
};
const mockRepo = {
  listLatestCommercialChecks: jest.fn(),
  createCommercialCheck: jest.fn(),
  updateCommercialCheck: jest.fn(),
  upsertTurnRun: jest.fn(),
  getMemorySnapshot: jest.fn(),
  compareAndSetMemorySnapshot: jest.fn(),
  claimTurnRun: jest.fn(),
  runInTransaction: jest.fn(),
  transitionThreadStage: jest.fn(),
  prepareTurnResolution: jest.fn(),
  persistEffectResult: jest.fn(),
  insertCommandResult: jest.fn(),
};
const mockCache = {
  get: jest.fn(),
  set: jest.fn(),
};
const mockLeadAnalysis = {
  findBySession: jest.fn(),
};

function buildService(): ConversationalTurnService {
  return new ConversationalTurnService(
    mockThreadEvents as any,
    mockThreadGateway as any,
    mockRepo as any,
    mockCache as any,
    mockLeadAnalysis as any,
  );
}

function seedThread(): void {
  mockThreadGateway.getThreadSnapshot.mockResolvedValue({
    threadStage: 'intencion_requisitos',
    attentionMode: 'N8N',
    threadStatus: 'OPEN',
    stageControl: null,
  });
  mockThreadEvents.listMessages.mockResolvedValue([
    {
      externalEventId: 'evt-1',
      messageExternalId: null,
      direction: 'INCOMING',
      contentText: 'quiero el plan de 5990',
      occurredAt: new Date('2026-07-16T10:00:00.000Z'),
    },
  ]);
  mockRepo.listLatestCommercialChecks.mockResolvedValue([]);
  mockLeadAnalysis.findBySession.mockResolvedValue(null);
  mockThreadGateway.getStageTemplatePaths.mockResolvedValue({
    stage_actual: 'intencion_requisitos',
    caminos: [{ nuevo_stage: 'oferta', stage_route: 'offer' }],
  });
  mockRepo.getMemorySnapshot.mockResolvedValue(null);
  mockRepo.runInTransaction.mockImplementation((fn) => fn({ tx: true }));
  mockThreadGateway.invalidateThreadCache.mockResolvedValue(undefined);
  mockThreadGateway.notifyThreadUpsert.mockResolvedValue(undefined);
}

describe('ConversationalTurnService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    seedThread();
    mockCache.get.mockResolvedValue(undefined);
  });

  it('construye ragTurnRequest y lo guarda en cache por 6 horas', async () => {
    const service = buildService();

    const result = await service.buildRagTurnRequest({ sessionId: 'sess-1' });

    expect(result.schemaVersion).toBe('v0');
    expect(result.context.sessionId).toBe('sess-1');
    expect(result.context.messages).toEqual([
      {
        messageId: 'evt-1',
        direction: 'INCOMING',
        text: 'quiero el plan de 5990',
        createdAt: '2026-07-16T10:00:00.000Z',
      },
    ]);
    expect(result.context.turnInput).toEqual({
      currentMessageId: 'evt-1',
      rawText: 'quiero el plan de 5990',
      normalizedText: 'quiero el plan de 5990',
      mediaText: null,
      inputCompleteness: 'text_available',
      normalizationErrors: [],
    });
    expect(result.context.capabilities).toEqual(
      expect.objectContaining({
        backendCommands: expect.arrayContaining([
          'persist_context_delta',
          'update_commercial_check_result',
        ]),
        operationalLimits: expect.objectContaining({
          llmMaxTokens: 9000,
          redisCacheRole: 'cache_only',
        }),
      }),
    );
    expect(mockCache.set).toHaveBeenCalledWith(
      expect.stringMatching(/^rag-turn-request:v0:/),
      result,
      21600,
    );
  });

  it('devuelve cache cuando la firma del contexto ya existe', async () => {
    const cached = {
      schemaVersion: 'v0',
      requestId: 'cached-request',
      context: { sessionId: 'sess-1' },
    };
    mockCache.get.mockResolvedValue(cached);
    const service = buildService();

    const result = await service.buildRagTurnRequest({ sessionId: 'sess-1' });

    expect(result).toBe(cached);
    expect(mockCache.set).not.toHaveBeenCalled();
  });

  it('usa override de transcripcion para no enviar placeholder multimedia a RAG', async () => {
    mockThreadEvents.listMessages.mockResolvedValue([
      {
        externalEventId: 'evt-audio',
        messageExternalId: null,
        direction: 'INCOMING',
        contentText: '[audio]',
        occurredAt: new Date('2026-07-16T10:00:00.000Z'),
      },
    ]);
    const service = buildService();

    const result = await service.buildRagTurnRequest({
      sessionId: 'sess-1',
      currentMessageId: 'evt-audio',
      messageTextOverrides: {
        'evt-audio': 'quiero contratar el plan',
      },
      turnInputOverride: {
        currentMessageId: 'evt-audio',
        rawText: null,
        normalizedText: 'quiero contratar el plan',
        mediaText: 'quiero contratar el plan',
        inputCompleteness: 'media_text_available',
        normalizationErrors: [],
      },
    });

    expect(result.context.messages).toEqual([
      {
        messageId: 'evt-audio',
        direction: 'INCOMING',
        text: 'quiero contratar el plan',
        createdAt: '2026-07-16T10:00:00.000Z',
      },
    ]);
    expect(result.context.turnInput).toEqual({
      currentMessageId: 'evt-audio',
      rawText: null,
      normalizedText: 'quiero contratar el plan',
      mediaText: 'quiero contratar el plan',
      inputCompleteness: 'media_text_available',
      normalizationErrors: [],
    });
  });

  it('incluye leadAnalysis existente sin inventar valores', async () => {
    mockLeadAnalysis.findBySession.mockResolvedValue({
      leadType: 'LEAD',
      ageRange: 'RANGO_65_PLUS',
      sex: 'FEMENINO',
      customerType: 'NO_DEFINIDO',
      purchaseIntent: 'PORTABILIDAD',
      result: 'EN_PROCESO',
      verbalizationTags: ['requiere_apoyo'],
      verbalizationText: 'Cliente poco autónomo',
      updatedAt: new Date('2026-07-16T11:00:00.000Z'),
    });
    const service = buildService();

    const result = await service.buildRagTurnRequest({ sessionId: 'sess-1' });

    expect(result.context.leadAnalysis).toEqual({
      leadType: 'LEAD',
      ageRange: 'RANGO_65_PLUS',
      sex: 'FEMENINO',
      customerType: 'NO_DEFINIDO',
      purchaseIntent: 'PORTABILIDAD',
      result: 'EN_PROCESO',
      verbalizationTags: ['requiere_apoyo'],
      verbalizationText: 'Cliente poco autónomo',
      updatedAt: '2026-07-16T11:00:00.000Z',
    });
  });

  it('construye ConversationContextV1 con turnId y fingerprint estables', async () => {
    const service = buildService();

    const result = await service.ensureTurnContext({
      sessionId: 'sess-1',
      currentMessageId: 'evt-1',
      eventId: 'incoming:evt-1',
      triggerType: 'incoming_message',
      causationId: 'evt-1',
      normalizedText: 'quiero el plan de 5990',
      executionMode: 'shadow',
      originalMessageType: 'text',
      textExtractionStatus: 'not_required',
    });

    expect(result).toEqual(
      expect.objectContaining({
        schemaVersion: 'conversation-context.v1',
        turnId: expect.stringMatching(/^[a-f0-9]{32}$/),
        contextFingerprint: expect.stringMatching(/^sha256:[a-f0-9]{64}$/),
        trigger: expect.objectContaining({
          type: 'incoming_message',
          eventId: 'incoming:evt-1',
        }),
        currentInput: expect.objectContaining({
          normalizedText: 'quiero el plan de 5990',
        }),
        memory: expect.objectContaining({ revision: 0 }),
        allowedStagePaths: [{ nuevo_stage: 'oferta', stage_route: 'offer' }],
      }),
    );
  });

  it('marca checks detectados con el modo de ejecución del trigger', async () => {
    const service = buildService();
    mockRepo.createCommercialCheck.mockResolvedValue({});

    await service.ensureTurnContext({
      sessionId: 'sess-1',
      currentMessageId: 'evt-1',
      eventId: 'evt-check-mode',
      triggerType: 'incoming_message',
      normalizedText: 'mi rut es 12.345.678-5',
      executionMode: 'shadow',
    });

    expect(mockRepo.createCommercialCheck).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'sess-1',
        checkType: 'rut',
        subject: { rut: '12345678-5' },
        operationMode: 'shadow',
      }),
    );
  });

  it('aplica patch de memoria con evidencia y compare-and-set', async () => {
    const service = buildService();
    mockRepo.getMemorySnapshot.mockResolvedValue({
      sessionId: 'sess-1',
      revision: 2,
      activeGoal: null,
      knownData: {},
      openQuestions: [],
      resolvedQuestions: [],
      doNotAsk: [],
      activeMenu: null,
      pendingOperation: null,
      lastResolutionId: null,
      updatedAt: new Date(),
    });
    mockRepo.compareAndSetMemorySnapshot.mockImplementation((input) => ({
      sessionId: input.sessionId,
      revision: 3,
      activeGoal: input.activeGoal,
      knownData: input.knownData,
      openQuestions: input.openQuestions,
      resolvedQuestions: input.resolvedQuestions,
      doNotAsk: input.doNotAsk,
      activeMenu: input.activeMenu,
      pendingOperation: input.pendingOperation,
      lastResolutionId: input.lastResolutionId,
      updatedAt: new Date(),
    }));

    const result = await service.applyMemoryPatch({
      sessionId: 'sess-1',
      turnId: 'turn-1',
      resolutionId: 'resolution-1',
      patch: {
        expectedRevision: 2,
        operations: [
          {
            operation: 'open_question',
            key: 'phone_lines',
            evidenceMessageIds: ['msg-1'],
          },
        ],
      },
    });

    expect(result).toEqual(
      expect.objectContaining({
        revision: 3,
        openQuestions: [
          expect.objectContaining({
            key: 'phone_lines',
            askedAtTurnId: 'turn-1',
          }),
        ],
        lastResolutionId: 'resolution-1',
      }),
    );
  });

  it('rechaza patch de memoria con revisión obsoleta', async () => {
    const service = buildService();
    mockRepo.getMemorySnapshot.mockResolvedValue({
      sessionId: 'sess-1',
      revision: 4,
      knownData: {},
      openQuestions: [],
      resolvedQuestions: [],
      doNotAsk: [],
    });

    await expect(
      service.applyMemoryPatch({
        sessionId: 'sess-1',
        turnId: 'turn-1',
        resolutionId: 'resolution-1',
        patch: { expectedRevision: 3, operations: [] },
      }),
    ).rejects.toThrow('memory_revision_conflict');
    expect(mockRepo.compareAndSetMemorySnapshot).not.toHaveBeenCalled();
  });

  it('reclama un turno con lease por defecto de 60 segundos', async () => {
    const service = buildService();
    mockRepo.claimTurnRun.mockResolvedValue({
      acquired: true,
      disposition: 'acquired',
      turnId: 'turn-1',
    });
    const input = {
      turnId: 'turn-1',
      attemptId: '7d119eb5-8e7c-4d03-9db7-407fc0b32972',
      sessionId: 'sess-1',
      triggerType: 'incoming_message' as const,
      contextFingerprint: `sha256:${'a'.repeat(64)}`,
      leaseOwner: 'n8n-worker-1',
      threadVersion: 3,
      currentMessageId: 'msg-3',
      context: { schemaVersion: 'conversation-context.v1' },
    };

    const result = await service.claimTurnRun(input);

    expect(result).toEqual(expect.objectContaining({ acquired: true }));
    expect(mockRepo.claimTurnRun).toHaveBeenCalledWith({
      ...input,
      leaseTtlSeconds: 60,
    });
  });

  it('rechaza reutilizar turnId con otro fingerprint', async () => {
    const service = buildService();
    mockRepo.claimTurnRun.mockResolvedValue({
      acquired: false,
      disposition: 'conflict',
    });

    await expect(service.claimTurnRun({} as any)).rejects.toThrow(
      'turn_context_fingerprint_conflict',
    );
  });

  it('aplica transición permitida y registra evento en la misma transacción', async () => {
    const service = buildService();
    mockRepo.transitionThreadStage.mockResolvedValue({
      disposition: 'applied',
      actualStage: 'oferta',
      threadId: '47fc942e-fd32-4d79-891b-6f31a23b9314',
      actorExternalId: 'actor-1',
      objectType: 'WHATSAPP',
      sourceChannel: 'baileys_whatsapp',
    });

    const result = await service.transitionStage({
      sessionId: 'sess-1',
      turnId: 'turn-1',
      effectId: 'turn-1:transition_stage:1',
      expectedStage: 'inicio',
      targetStage: 'oferta',
      route: 'offer',
      reasonCode: 'offer_requested',
    });

    expect(result).toEqual(
      expect.objectContaining({
        disposition: 'applied',
        previousStage: 'inicio',
        threadStage: 'oferta',
      }),
    );
    expect(mockThreadEvents.recordThreadEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'THREAD_STAGE_CHANGED',
        dedupeKey: 'stage-transition:turn-1:transition_stage:1',
      }),
      { tx: true },
    );
  });

  it('rechaza camino de stage no permitido', async () => {
    const service = buildService();
    mockRepo.transitionThreadStage.mockResolvedValue({
      disposition: 'invalid_path',
      actualStage: 'inicio',
    });

    await expect(
      service.transitionStage({
        sessionId: 'sess-1',
        turnId: 'turn-1',
        effectId: 'turn-1:transition_stage:1',
        expectedStage: 'inicio',
        targetStage: 'inexistente',
      }),
    ).rejects.toThrow('Unprocessable Entity');
    expect(mockThreadEvents.recordThreadEvent).not.toHaveBeenCalled();
  });

  it('persiste resolución y patch de memoria en la misma transacción', async () => {
    const service = buildService();
    mockRepo.prepareTurnResolution.mockResolvedValue({
      disposition: 'applied',
    });
    mockRepo.getMemorySnapshot.mockResolvedValue(null);
    mockRepo.compareAndSetMemorySnapshot.mockImplementation((input) => ({
      sessionId: input.sessionId,
      revision: 1,
      activeGoal: input.activeGoal,
      knownData: input.knownData,
      openQuestions: input.openQuestions,
      resolvedQuestions: input.resolvedQuestions,
      doNotAsk: input.doNotAsk,
      activeMenu: input.activeMenu,
      pendingOperation: input.pendingOperation,
      lastResolutionId: input.lastResolutionId,
      updatedAt: new Date(),
    }));

    const result = await service.persistTurnResolution('turn-1', {
      sessionId: 'sess-1',
      resolutionId: 'resolution-1',
      contextFingerprint: `sha256:${'a'.repeat(64)}`,
      resolverVersion: 'resolver-v1',
      interpretation: { intent: 'offer' },
      decision: { action: 'ask_data' },
      memoryPatchProposal: {
        expectedRevision: 0,
        operations: [
          {
            operation: 'open_question',
            key: 'phone_lines',
            evidenceMessageIds: ['msg-1'],
          },
        ],
      },
    });

    expect(result).toEqual(
      expect.objectContaining({
        disposition: 'applied',
        runStatus: 'resolved',
        memory: expect.objectContaining({ revision: 1 }),
      }),
    );
    expect(mockRepo.prepareTurnResolution).toHaveBeenCalledWith(
      expect.objectContaining({
        turnId: 'turn-1',
        resolutionId: 'resolution-1',
        resolutionFingerprint: expect.stringMatching(/^sha256:[a-f0-9]{64}$/),
      }),
      { tx: true },
    );
    expect(mockRepo.getMemorySnapshot).toHaveBeenCalledWith('sess-1', {
      tx: true,
    });
    expect(mockRepo.compareAndSetMemorySnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ client: { tx: true } }),
    );
  });

  it('no reaplica memoria al reintentar la misma resolución', async () => {
    const service = buildService();
    mockRepo.prepareTurnResolution.mockResolvedValue({
      disposition: 'idempotent',
    });

    const result = await service.persistTurnResolution('turn-1', {
      sessionId: 'sess-1',
      resolutionId: 'resolution-1',
      contextFingerprint: `sha256:${'a'.repeat(64)}`,
      resolverVersion: 'resolver-v1',
      interpretation: { intent: 'offer' },
      decision: { action: 'ask_data' },
      memoryPatchProposal: {
        expectedRevision: 0,
        operations: [
          {
            operation: 'open_question',
            key: 'phone_lines',
            evidenceMessageIds: ['msg-1'],
          },
        ],
      },
    });

    expect(result).toEqual(
      expect.objectContaining({ disposition: 'idempotent', memory: null }),
    );
    expect(mockRepo.compareAndSetMemorySnapshot).not.toHaveBeenCalled();
  });

  it('rechaza resolución contra otro contextFingerprint', async () => {
    const service = buildService();
    mockRepo.prepareTurnResolution.mockResolvedValue({
      disposition: 'context_conflict',
    });

    await expect(
      service.persistTurnResolution('turn-1', {
        sessionId: 'sess-1',
        resolutionId: 'resolution-1',
        contextFingerprint: `sha256:${'b'.repeat(64)}`,
        resolverVersion: 'resolver-v1',
        interpretation: {},
        decision: {},
      }),
    ).rejects.toThrow('turn_context_fingerprint_conflict');
  });

  it('persiste efecto terminal y solicita liberar el lease', async () => {
    const service = buildService();
    mockRepo.persistEffectResult.mockResolvedValue({
      disposition: 'applied',
    });

    const result = await service.persistEffectResult(
      'turn-1',
      'turn-1:send_message:1',
      {
        sessionId: 'sess-1',
        effectType: 'send_message',
        status: 'executed',
        resultRef: 'message:wa-1',
        runStatus: 'completed',
        releaseLease: true,
      },
    );

    expect(result).toEqual(
      expect.objectContaining({
        disposition: 'applied',
        runStatus: 'completed',
        leaseReleased: true,
      }),
    );
    expect(mockRepo.persistEffectResult).toHaveBeenCalledWith(
      expect.objectContaining({
        turnId: 'turn-1',
        effectId: 'turn-1:send_message:1',
      }),
      { tx: true },
    );
  });

  it('impide liberar lease con estado no terminal', async () => {
    const service = buildService();

    expect(() =>
      service.persistEffectResult('turn-1', 'turn-1:precheck:1', {
        sessionId: 'sess-1',
        effectType: 'run_precheck',
        status: 'executed',
        runStatus: 'waiting_external',
        releaseLease: true,
      }),
    ).toThrow('release_lease_requires_terminal_run_status');
    expect(mockRepo.persistEffectResult).not.toHaveBeenCalled();
  });

  it('persiste ragTurnResponse incluyendo executionPlan', async () => {
    const service = buildService();
    mockRepo.upsertTurnRun.mockResolvedValue({ id: 'turn-run-1' });

    await service.persistRagTurnResponse({
      requestId: 'req-1',
      sessionId: 'sess-1',
      threadVersion: 3,
      messageId: 'msg-3',
      ragTurnRequest: { schemaVersion: 'v0' },
      turnInterpretation: { semanticFocus: { meaningId: 'unclassified' } },
      contextDelta: { proposedUpdates: {} },
      policyDecision: { action: 'ask_data' },
      orchestrationEnvelope: { routeKey: 'clarify_discriminator' },
      executionPlan: {
        routeKey: 'clarify_discriminator',
        steps: [{ executor: 'rag_support', operation: 'POST /soporte' }],
      },
      validation: { accepted: true, errors: [] },
      status: 'completed',
    });

    expect(mockRepo.upsertTurnRun).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'req-1',
        executionPlan: {
          routeKey: 'clarify_discriminator',
          steps: [{ executor: 'rag_support', operation: 'POST /soporte' }],
        },
      }),
    );
  });

  it('normaliza execution step results como command_result idempotente', async () => {
    const service = buildService();

    await service.persistExecutionStepResults([
      {
        requestId: 'req-1',
        sessionId: 'sess-1',
        stepId: 'msg-1:3:run_precheck_rut',
        sourceCommandType: 'run_precheck_rut',
        idempotencyKey: 'idem-1',
        status: 'executed',
        result: { precheckJobId: 'job-1' },
      },
    ]);

    expect(mockRepo.insertCommandResult).toHaveBeenCalledWith({
      commandResultId: expect.any(String),
      requestId: 'req-1',
      sessionId: 'sess-1',
      commandId: 'msg-1:3:run_precheck_rut',
      commandType: 'run_precheck_rut',
      status: 'executed',
      result: { precheckJobId: 'job-1', idempotencyKey: 'idem-1' },
      errorCode: null,
      errorMessage: null,
    });
  });
});
