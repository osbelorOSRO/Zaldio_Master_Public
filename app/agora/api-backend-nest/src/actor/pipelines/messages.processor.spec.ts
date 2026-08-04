jest.mock('../../shared/otel-bullmq', () => ({
  withJobSpan: jest.fn((_carrier, _name, fn) => fn()),
  injectOtelToJob: jest.fn(() => ({ traceparent: 'trace-1' })),
}));

import { MessagesProcessor } from './messages.processor';

const mockTx = {};

const mockPrisma = {
  $transaction: jest.fn((cb: (tx: any) => Promise<any>) => cb(mockTx)),
};
const mockActorEvents = {
  registerEvent: jest.fn(),
};
const mockBootstrap = {
  ensureActorExists: jest.fn(),
};
const mockScoring = {
  getLifecycleState: jest.fn(),
};
const mockNormalizer = {
  resolveDirection: jest.fn(),
};
const mockDelegationGate = {
  isInboxMessageEvent: jest.fn(),
  isDelegableIncomingEvent: jest.fn(),
  getDelegationControlState: jest.fn(),
  clearAwaitingFirstIncomingDelegate: jest.fn(),
  buildThreadDelegationPayload: jest.fn(),
  getLatestLifecycleState: jest.fn(),
};
const mockMessagePersistence = {
  handlePageEcho: jest.fn(),
  persistMessageSession: jest.fn(),
};
const mockIntegrationConfig = {
  getConfig: jest.fn(),
};
const mockDelegationQueue = {
  add: jest.fn(),
};
const mockThreadDelegationQueue = {
  add: jest.fn(),
};

function makeProcessor() {
  return new MessagesProcessor(
    mockPrisma as any,
    mockActorEvents as any,
    mockBootstrap as any,
    mockScoring as any,
    mockNormalizer as any,
    mockDelegationGate as any,
    mockMessagePersistence as any,
    mockIntegrationConfig as any,
    mockDelegationQueue as any,
    mockThreadDelegationQueue as any,
  );
}

function makeJob(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-1',
    name: 'meta.message',
    data: {
      externalEventId: 'evt-1',
      actorExternalId: 'actor-1',
      provider: 'META',
      objectType: 'PAGE',
      pipeline: 'MESSAGE',
      eventType: 'messaging.message',
      occurredAt: '2026-01-01T00:00:00.000Z',
      payload: {},
      _otel: {},
    },
    opts: { attempts: 5 },
    attemptsMade: 0,
    ...overrides,
  } as any;
}

describe('MessagesProcessor', () => {
  let processor: MessagesProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = makeProcessor();
    mockPrisma.$transaction.mockImplementation(
      (cb: (tx: any) => Promise<any>) => cb(mockTx),
    );
    mockActorEvents.registerEvent.mockResolvedValue(undefined);
    mockBootstrap.ensureActorExists.mockResolvedValue(undefined);
    mockNormalizer.resolveDirection.mockReturnValue('incoming');
    mockDelegationGate.isInboxMessageEvent.mockReturnValue(true);
    mockDelegationGate.isDelegableIncomingEvent.mockReturnValue(true);
    mockDelegationGate.getDelegationControlState.mockResolvedValue({
      blocked: false,
      sessionId: 'sess-1',
      attentionMode: 'SIMPLIFICA',
    });
    mockDelegationGate.getLatestLifecycleState.mockResolvedValue('OPEN');
    mockDelegationGate.buildThreadDelegationPayload.mockResolvedValue({
      externalEventId: 'evt-1',
      actorExternalId: 'actor-1',
      sessionId: 'sess-1',
      provider: 'META',
      objectType: 'PAGE',
    });
    mockMessagePersistence.persistMessageSession.mockResolvedValue({
      inserted: true,
      primedFirstDelegate: false,
    });
    mockIntegrationConfig.getConfig.mockResolvedValue({
      simplifica_enabled: true,
    });
    mockScoring.getLifecycleState.mockResolvedValue({ isTerminal: false });
    mockDelegationQueue.add.mockResolvedValue({ id: 'delegation-1' });
    mockThreadDelegationQueue.add.mockResolvedValue({ id: 'thread-1' });
  });

  it('ignora job names desconocidos sin entrar al span ni tocar dependencias', async () => {
    await expect(
      processor.process(makeJob({ name: 'other.message' })),
    ).resolves.toBeUndefined();

    expect(mockActorEvents.registerEvent).not.toHaveBeenCalled();
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('maneja message_echo y corta antes de delegación', async () => {
    await processor.process(
      makeJob({
        data: { ...makeJob().data, eventType: 'messaging.message_echo' },
      }),
    );

    expect(mockMessagePersistence.handlePageEcho).toHaveBeenCalledWith(
      expect.objectContaining({ externalEventId: 'evt-1' }),
    );
    expect(mockMessagePersistence.persistMessageSession).not.toHaveBeenCalled();
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('corta cuando el evento inbox ya estaba persistido', async () => {
    mockMessagePersistence.persistMessageSession.mockResolvedValue({
      inserted: false,
      primedFirstDelegate: false,
    });

    await processor.process(makeJob());

    expect(mockMessagePersistence.persistMessageSession).toHaveBeenCalled();
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
    expect(mockThreadDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('encola delegación thread y msg cuando el actor sigue elegible', async () => {
    await processor.process(makeJob());

    expect(mockThreadDelegationQueue.add).toHaveBeenCalledWith(
      'thread.msg.delegation',
      expect.objectContaining({
        externalEventId: 'evt-1',
        sessionId: 'sess-1',
        _otel: { traceparent: 'trace-1' },
      }),
      expect.objectContaining({
        jobId: 'thread_evt-1',
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 5000,
        removeOnFail: 5000,
      }),
    );
    expect(mockDelegationQueue.add).toHaveBeenCalledWith(
      'msg.delegation',
      expect.objectContaining({
        externalEventId: 'evt-1',
        actorExternalId: 'actor-1',
        _otel: { traceparent: 'trace-1' },
      }),
      expect.objectContaining({
        jobId: 'evt-1',
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 5000,
        removeOnFail: 5000,
      }),
    );
  });

  it('no llama queue.add antes de que termine el callback transaccional', async () => {
    let checkedBeforeCommit = false;
    mockPrisma.$transaction
      .mockImplementationOnce((cb: (tx: any) => Promise<any>) => cb(mockTx))
      .mockImplementationOnce(async (cb: (tx: any) => Promise<any>) => {
        const result = await cb(mockTx);
        expect(mockThreadDelegationQueue.add).not.toHaveBeenCalled();
        expect(mockDelegationQueue.add).not.toHaveBeenCalled();
        checkedBeforeCommit = true;
        return result;
      });

    await processor.process(makeJob());

    expect(checkedBeforeCommit).toBe(true);
    expect(mockThreadDelegationQueue.add).toHaveBeenCalledTimes(1);
    expect(mockDelegationQueue.add).toHaveBeenCalledTimes(1);
  });

  it('no encola nada si falla una escritura/lectura dentro de la transacción', async () => {
    mockDelegationGate.getLatestLifecycleState.mockRejectedValueOnce(
      new Error('db failed'),
    );

    await expect(processor.process(makeJob())).rejects.toThrow('db failed');

    expect(mockThreadDelegationQueue.add).not.toHaveBeenCalled();
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('encola solo thread delegation una vez después del commit cuando esa es la intención', async () => {
    mockDelegationGate.getLatestLifecycleState.mockResolvedValueOnce(
      'QUALIFIED',
    );

    await processor.process(makeJob());

    expect(mockThreadDelegationQueue.add).toHaveBeenCalledTimes(1);
    expect(mockThreadDelegationQueue.add).toHaveBeenCalledWith(
      'thread.msg.delegation',
      expect.objectContaining({
        externalEventId: 'evt-1',
        actorExternalId: 'actor-1',
        sessionId: 'sess-1',
        _otel: { traceparent: 'trace-1' },
      }),
      expect.objectContaining({
        jobId: 'thread_evt-1',
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 5000,
        removeOnFail: 5000,
      }),
    );
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('encola thread delegation para SIMPLIFICA en cualquier canal habilitado', async () => {
    mockDelegationGate.getDelegationControlState.mockResolvedValueOnce({
      blocked: false,
      sessionId: 'sess-1',
      attentionMode: 'SIMPLIFICA',
    });
    mockDelegationGate.getLatestLifecycleState.mockResolvedValueOnce(
      'QUALIFIED',
    );
    mockIntegrationConfig.getConfig.mockResolvedValueOnce({
      simplifica_enabled: true,
    });

    await processor.process(
      makeJob({
        data: {
          ...makeJob().data,
          provider: 'BAILEYS',
          objectType: 'WHATSAPP',
        },
      }),
    );

    expect(mockThreadDelegationQueue.add).toHaveBeenCalledTimes(1);
    expect(mockThreadDelegationQueue.add).toHaveBeenCalledWith(
      'thread.msg.delegation',
      expect.objectContaining({
        externalEventId: 'evt-1',
        sessionId: 'sess-1',
        provider: 'META',
        objectType: 'PAGE',
        _otel: { traceparent: 'trace-1' },
      }),
      expect.objectContaining({ jobId: 'thread_evt-1' }),
    );
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  // Fase B (2026-08-01, "salida de N8N"): ya no existe un respaldo N8N que
  // bloquear — simplifica_enabled=false con attentionMode=SIMPLIFICA
  // simplemente no delega nada (nunca cae a otro camino).
  it('no delega cuando simplifica_enabled está apagado', async () => {
    mockDelegationGate.getLatestLifecycleState.mockResolvedValueOnce(
      'QUALIFIED',
    );
    mockIntegrationConfig.getConfig.mockResolvedValueOnce({
      simplifica_enabled: false,
    });

    await processor.process(makeJob());

    expect(mockThreadDelegationQueue.add).not.toHaveBeenCalled();
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('encola solo message delegation una vez después del commit cuando esa es la intención', async () => {
    mockDelegationGate.getDelegationControlState.mockResolvedValueOnce({
      blocked: false,
      sessionId: null,
      attentionMode: 'N8N',
    });

    await processor.process(makeJob());

    expect(mockThreadDelegationQueue.add).not.toHaveBeenCalled();
    expect(mockDelegationQueue.add).toHaveBeenCalledTimes(1);
    expect(mockDelegationQueue.add).toHaveBeenCalledWith(
      'msg.delegation',
      {
        externalEventId: 'evt-1',
        actorExternalId: 'actor-1',
        occurredAt: '2026-01-01T00:00:00.000Z',
        payload: {},
        provider: 'META',
        objectType: 'PAGE',
        _otel: { traceparent: 'trace-1' },
      },
      {
        jobId: 'evt-1',
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 5000,
        removeOnFail: 5000,
      },
    );
  });

  it('no encola nada cuando no hay delegación', async () => {
    mockDelegationGate.isDelegableIncomingEvent.mockReturnValueOnce(false);

    await processor.process(makeJob());

    expect(mockThreadDelegationQueue.add).not.toHaveBeenCalled();
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('no silencia errores de queue.add post-commit y registra identificadores sin payload sensible', async () => {
    mockDelegationGate.getDelegationControlState.mockResolvedValueOnce({
      blocked: false,
      sessionId: null,
      attentionMode: 'N8N',
    });
    const loggerError = jest
      .spyOn((processor as any).logger, 'error')
      .mockImplementation();
    mockDelegationQueue.add.mockRejectedValueOnce(new Error('redis down'));

    await expect(
      processor.process(
        makeJob({
          data: {
            ...makeJob().data,
            payload: {
              text: 'no debe aparecer',
              access_token: 'secret-token',
            },
          },
        }),
      ),
    ).rejects.toThrow('redis down');

    expect(
      mockDelegationGate.clearAwaitingFirstIncomingDelegate,
    ).not.toHaveBeenCalled();
    expect(loggerError).toHaveBeenCalledWith(
      expect.stringContaining('post_commit_enqueue_failed'),
    );
    const logLine = String(loggerError.mock.calls[0][0]);
    expect(logLine).toContain('"queue":"q_msg_delegation"');
    expect(logLine).toContain('"jobName":"msg.delegation"');
    expect(logLine).toContain('"jobId":"evt-1"');
    expect(logLine).toContain('"externalEventId":"evt-1"');
    expect(logLine).toContain('"parentJobId":"job-1"');
    expect(logLine).toContain('"parentAttempt":1');
    expect(logLine).toContain('"message":"redis down"');
    expect(logLine).not.toContain('secret-token');
    expect(logLine).not.toContain('access_token');
    expect(logLine).not.toContain('no debe aparecer');
  });

  it('un retry del job padre reconstruye la misma intención y conserva el mismo jobId', async () => {
    mockDelegationGate.getDelegationControlState.mockResolvedValue({
      blocked: false,
      sessionId: null,
      attentionMode: 'N8N',
    });
    mockDelegationQueue.add
      .mockRejectedValueOnce(new Error('redis down'))
      .mockResolvedValueOnce({ id: 'delegation-1' });

    await expect(processor.process(makeJob())).rejects.toThrow('redis down');
    await processor.process(makeJob());

    expect(mockDelegationQueue.add).toHaveBeenCalledTimes(2);
    expect(mockDelegationQueue.add.mock.calls[0][2]).toEqual(
      expect.objectContaining({ jobId: 'evt-1' }),
    );
    expect(mockDelegationQueue.add.mock.calls[1][2]).toEqual(
      expect.objectContaining({ jobId: 'evt-1' }),
    );
    expect(mockDelegationQueue.add.mock.calls[1][1]).toEqual(
      mockDelegationQueue.add.mock.calls[0][1],
    );
    expect(mockDelegationGate.getLatestLifecycleState).toHaveBeenCalledTimes(2);
    expect(mockScoring.getLifecycleState).toHaveBeenCalledTimes(2);
    expect(
      mockDelegationGate.clearAwaitingFirstIncomingDelegate,
    ).not.toHaveBeenCalled();
  });

  it('si el enqueue quedó creado pero la respuesta falló, el retry usa el mismo jobId y no crea un segundo identificador', async () => {
    const createdJobIds = new Set<string>();
    mockDelegationGate.getDelegationControlState.mockResolvedValue({
      blocked: false,
      sessionId: null,
      attentionMode: 'N8N',
    });
    mockDelegationQueue.add
      .mockImplementationOnce((_name, _payload, options) => {
        createdJobIds.add(options.jobId);
        return Promise.reject(new Error('redis reply lost'));
      })
      .mockImplementationOnce((_name, _payload, options) => {
        createdJobIds.add(options.jobId);
        return Promise.resolve({ id: options.jobId });
      });

    await expect(processor.process(makeJob())).rejects.toThrow(
      'redis reply lost',
    );
    await processor.process(makeJob());

    expect(createdJobIds).toEqual(new Set(['evt-1']));
    expect(mockDelegationQueue.add).toHaveBeenCalledTimes(2);
    expect(mockDelegationQueue.add.mock.calls[0][2]).toEqual(
      expect.objectContaining({ jobId: 'evt-1' }),
    );
    expect(mockDelegationQueue.add.mock.calls[1][2]).toEqual(
      expect.objectContaining({ jobId: 'evt-1' }),
    );
  });

  it('registra y relanza fallos post-commit de thread delegation', async () => {
    mockDelegationGate.getLatestLifecycleState.mockResolvedValueOnce(
      'QUALIFIED',
    );
    const loggerError = jest
      .spyOn((processor as any).logger, 'error')
      .mockImplementation();
    mockThreadDelegationQueue.add.mockRejectedValueOnce(
      new Error('thread queue down'),
    );

    await expect(processor.process(makeJob())).rejects.toThrow(
      'thread queue down',
    );

    expect(loggerError).toHaveBeenCalledWith(
      expect.stringContaining('post_commit_enqueue_failed'),
    );
    const logLine = String(loggerError.mock.calls[0][0]);
    expect(logLine).toContain('"queue":"q_thread_msg_delegation"');
    expect(logLine).toContain('"jobName":"thread.msg.delegation"');
    expect(logLine).toContain('"jobId":"thread_evt-1"');
    expect(logLine).toContain('"externalEventId":"evt-1"');
    expect(logLine).toContain('"parentJobId":"job-1"');
    expect(mockDelegationQueue.add).not.toHaveBeenCalled();
  });

  it('si un cambio externo vuelve no elegible el segundo intento, no reconstruye la intención', async () => {
    mockDelegationGate.getDelegationControlState.mockResolvedValue({
      blocked: false,
      sessionId: null,
      attentionMode: 'N8N',
    });
    mockDelegationGate.getLatestLifecycleState
      .mockResolvedValueOnce('OPEN')
      .mockResolvedValueOnce('QUALIFIED');
    mockDelegationQueue.add.mockRejectedValueOnce(new Error('redis down'));

    await expect(processor.process(makeJob())).rejects.toThrow('redis down');
    await expect(processor.process(makeJob())).resolves.toBeUndefined();

    expect(mockDelegationQueue.add).toHaveBeenCalledTimes(1);
    expect(
      mockDelegationGate.clearAwaitingFirstIncomingDelegate,
    ).not.toHaveBeenCalled();
  });
});
