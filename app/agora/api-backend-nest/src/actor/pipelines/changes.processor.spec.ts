import { ChangesProcessor } from './changes.processor';

const mockTx = {};

const mockPrisma = {
  $transaction: jest.fn((cb: (tx: any) => Promise<any>) => cb(mockTx)),
  actor_lifecycle: {
    findFirst: jest.fn(),
  },
};
const mockActorEvents = {
  registerEvent: jest.fn(),
};
const mockBootstrap = {
  ensureActorExists: jest.fn(),
};
const mockScoring = {
  getLifecycleState: jest.fn(),
  applyDeltaIfNew: jest.fn(),
};
const mockTransitionsQueue = {
  add: jest.fn(),
};

function makeProcessor() {
  return new ChangesProcessor(
    mockPrisma as any,
    mockActorEvents as any,
    mockBootstrap as any,
    mockScoring as any,
    mockTransitionsQueue as any,
  );
}

function makeJob(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-1',
    name: 'meta.change',
    data: {
      externalEventId: 'evt-1',
      actorExternalId: 'actor-1',
      provider: 'META',
      objectType: 'PAGE',
      pipeline: 'CHANGE',
      eventType: 'lead.updated',
      payload: {},
      occurredAt: '2026-01-01T00:00:00.000Z',
    },
    ...overrides,
  } as any;
}

describe('ChangesProcessor', () => {
  let processor: ChangesProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = makeProcessor();
    mockPrisma.$transaction.mockImplementation(
      (cb: (tx: any) => Promise<any>) => cb(mockTx),
    );
    mockActorEvents.registerEvent.mockResolvedValue(undefined);
    mockBootstrap.ensureActorExists.mockResolvedValue(undefined);
    mockScoring.applyDeltaIfNew.mockResolvedValue(undefined);
  });

  it('ignora jobs con name distinto', async () => {
    await expect(
      processor.process(makeJob({ name: 'other.change' })),
    ).resolves.toBeUndefined();

    expect(mockActorEvents.registerEvent).not.toHaveBeenCalled();
    expect(mockTransitionsQueue.add).not.toHaveBeenCalled();
  });

  it('corta dentro de la transaccion cuando el actor ya es terminal', async () => {
    mockScoring.getLifecycleState.mockResolvedValue({ isTerminal: true });
    mockPrisma.actor_lifecycle.findFirst.mockResolvedValue({
      state: 'BLOCKED',
    });

    await processor.process(makeJob());

    expect(mockScoring.applyDeltaIfNew).not.toHaveBeenCalled();
    expect(mockTransitionsQueue.add).not.toHaveBeenCalled();
  });

  it('aplica scoring y encola transición cuando no está terminal', async () => {
    mockScoring.getLifecycleState.mockResolvedValue({ isTerminal: false });
    mockPrisma.actor_lifecycle.findFirst.mockResolvedValue({
      state: 'CONTACTED',
    });

    await processor.process(makeJob());

    expect(mockActorEvents.registerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        externalEventId: 'evt-1',
        actorExternalId: 'actor-1',
        eventType: 'lead.updated',
      }),
    );
    expect(mockBootstrap.ensureActorExists).toHaveBeenCalledWith(
      mockTx,
      'actor-1',
    );
    expect(mockScoring.applyDeltaIfNew).toHaveBeenCalledWith(
      mockTx,
      expect.objectContaining({
        actorExternalId: 'actor-1',
        externalEventId: 'evt-1',
        delta: '0',
        signalType: 'change:lead.updated',
      }),
    );
    expect(mockTransitionsQueue.add).toHaveBeenCalledWith(
      'actor.transition.evaluate',
      {
        actorExternalId: 'actor-1',
        triggerExternalEventId: 'evt-1',
      },
      { jobId: 'tr:evt-1' },
    );
  });
});
