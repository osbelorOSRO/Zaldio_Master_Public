import { MsgDelegationProcessor } from './msg-delegation.processor';

jest.mock('../../shared/otel-bullmq', () => ({
  withJobSpan: jest.fn((_carrier, _name, fn) => fn()),
}));

const mockContext = {
  build: jest.fn(),
};
const mockGateway = {
  classify: jest.fn(),
};
const mockResolution = {
  resolve: jest.fn(),
};
const mockAvailability = {
  pingPrecheck: jest.fn(),
  recordSignalClassification: jest.fn(),
};

function makeProcessor() {
  return new MsgDelegationProcessor(
    mockContext as any,
    mockGateway as any,
    mockResolution as any,
    mockAvailability as any,
  );
}

function makeJob(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-1',
    name: 'msg.delegation',
    timestamp: 1000,
    processedOn: 2000,
    attemptsMade: 1,
    opts: { attempts: 5 },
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
    ...overrides,
  } as any;
}

describe('MsgDelegationProcessor', () => {
  let processor: MsgDelegationProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = makeProcessor();
    mockContext.build.mockResolvedValue({
      sessionId: 'META:PAGE:actor-1',
      eventKind: 'message',
      isEcho: false,
      history: [
        {
          session_id: 'META:PAGE:actor-1',
          direction: 'INCOMING',
          event_kind: 'message',
          content_text: 'Hola',
          occurred_at: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    mockGateway.classify.mockResolvedValue({
      hasSignal: true,
      signalType: 'intent_buy_interest',
      confidence: 0.92,
      reason: 'matched',
    });
    mockResolution.resolve.mockResolvedValue({
      accepted: true,
      finalizedInline: true,
      hasSignal: true,
      transitionEnqueued: true,
    });
  });

  it('ignora nombres de job desconocidos', async () => {
    const result = await processor.process(makeJob({ name: 'other.job' }));

    expect(result).toEqual({
      status: 'ignored',
      finalizedInline: true,
      metadata: { ignoredJobName: 'other.job' },
    });
    expect(mockContext.build).not.toHaveBeenCalled();
  });

  it('clasifica directo con RAG y resuelve inline', async () => {
    const result = await processor.process(makeJob());

    expect(mockAvailability.pingPrecheck).toHaveBeenCalledWith(
      'actor-1',
      'evt-1',
    );
    expect(mockContext.build).toHaveBeenCalledWith({
      externalEventId: 'evt-1',
      eventKind: 'message',
      isEcho: false,
    });
    expect(mockGateway.classify).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'META:PAGE:actor-1',
        eventKind: 'message',
      }),
    );
    expect(mockAvailability.recordSignalClassification).toHaveBeenCalledWith({
      actorExternalId: 'actor-1',
      externalEventId: 'evt-1',
      ok: true,
      statusCode: 200,
      source: 'RAG',
    });
    expect(mockResolution.resolve).toHaveBeenCalledWith({
      externalEventId: 'evt-1',
      actorExternalId: 'actor-1',
      result: expect.objectContaining({
        hasSignal: true,
        signalType: 'intent_buy_interest',
      }),
      metadata: expect.objectContaining({
        source: 'rag.inline',
        sessionId: 'META:PAGE:actor-1',
        eventKind: 'message',
        queueName: 'q_msg_delegation',
        jobId: 'job-1',
        jobName: 'msg.delegation',
      }),
    });
    expect(result).toEqual({
      accepted: true,
      finalizedInline: true,
      hasSignal: true,
      transitionEnqueued: true,
    });
  });

  it('falla el job si RAG falla para que BullMQ reintente', async () => {
    mockGateway.classify.mockRejectedValue(new Error('rag timeout'));

    await expect(processor.process(makeJob())).rejects.toThrow('rag timeout');

    expect(mockAvailability.recordSignalClassification).not.toHaveBeenCalled();
    expect(mockResolution.resolve).not.toHaveBeenCalled();
  });
});
