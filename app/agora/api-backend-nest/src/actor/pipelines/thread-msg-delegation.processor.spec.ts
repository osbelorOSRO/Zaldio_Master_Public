import { ThreadMsgDelegationProcessor } from './thread-msg-delegation.processor';

jest.mock('../../shared/otel-bullmq', () => ({
  withJobSpan: jest.fn((_carrier, _name, fn) => fn()),
}));

const mockIntegrationConfig = {
  getConfig: jest.fn(),
};
const mockSimplificaPublisher = {
  publish: jest.fn(),
};

function makeProcessor() {
  return new ThreadMsgDelegationProcessor(
    mockIntegrationConfig as any,
    mockSimplificaPublisher as any,
  );
}

function makeJob(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-1',
    name: 'thread.msg.delegation',
    timestamp: 1000,
    processedOn: 2000,
    attemptsMade: 1,
    opts: { attempts: 5 },
    data: {
      externalEventId: 'evt-1',
      actorExternalId: 'actor-1',
      sessionId: 'sess-1',
      provider: 'META',
      objectType: 'PAGE',
      attentionMode: 'SIMPLIFICA',
      _otel: {},
    },
    ...overrides,
  } as any;
}

// Fase B (2026-08-01, "salida de N8N"): este procesador ya no llama a
// ningún webhook N8N — solo publica a SIMPLIFICA cuando attentionMode lo
// pide y el canal lo tiene habilitado; en cualquier otro caso queda
// 'skipped', nunca cae a un respaldo N8N.
describe('ThreadMsgDelegationProcessor', () => {
  let processor: ThreadMsgDelegationProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = makeProcessor();
  });

  it('ignora jobs con name distinto', async () => {
    const result = await processor.process(
      makeJob({ name: 'other.thread.job' }),
    );

    expect(result).toEqual({ status: 'ignored' });
    expect(mockSimplificaPublisher.publish).not.toHaveBeenCalled();
  });

  it('publica a SIMPLIFICA cuando attentionMode=SIMPLIFICA y el canal lo tiene habilitado', async () => {
    mockIntegrationConfig.getConfig.mockResolvedValue({
      simplifica_enabled: true,
    });

    const result = await processor.process(makeJob());

    expect(mockSimplificaPublisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        externalEventId: 'evt-1',
        sessionId: 'sess-1',
      }),
    );
    expect(result).toEqual({
      status: 'accepted',
      pending: false,
      metadata: { source: 'simplifica' },
    });
  });

  it('no publica y devuelve skipped cuando el canal no tiene SIMPLIFICA habilitado', async () => {
    mockIntegrationConfig.getConfig.mockResolvedValue({
      simplifica_enabled: false,
    });

    const result = await processor.process(makeJob());

    expect(mockSimplificaPublisher.publish).not.toHaveBeenCalled();
    expect(result).toEqual({ status: 'skipped', reason: 'not_simplifica' });
  });

  it('no publica y devuelve skipped cuando attentionMode no es SIMPLIFICA', async () => {
    mockIntegrationConfig.getConfig.mockResolvedValue({
      simplifica_enabled: true,
    });

    const result = await processor.process(
      makeJob({
        data: {
          externalEventId: 'evt-1',
          actorExternalId: 'actor-1',
          sessionId: 'sess-1',
          provider: 'META',
          objectType: 'PAGE',
          attentionMode: 'HUMAN',
          _otel: {},
        },
      }),
    );

    expect(mockSimplificaPublisher.publish).not.toHaveBeenCalled();
    expect(result).toEqual({ status: 'skipped', reason: 'not_simplifica' });
  });
});
