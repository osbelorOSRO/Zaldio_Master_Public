import { ActorTransitionsProcessor } from './actor-transitions.processor';
import { ActorLifecycleState } from '../actor.types';

const mockTx = {
  actor_lifecycle: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  actor_score: {
    findUnique: jest.fn(),
  },
};

const mockPrisma = {
  $transaction: jest.fn((cb: (tx: any) => Promise<any>) => cb(mockTx)),
};

const mockRules = {
  resolveNextState: jest.fn(),
};

function makeProcessor() {
  return new ActorTransitionsProcessor(mockPrisma as any, mockRules as any);
}

function makeJob(data: Record<string, unknown> = {}) {
  return {
    data: {
      actorExternalId: 'actor-1',
      triggerExternalEventId: 'evt-1',
      ...data,
    },
  } as any;
}

describe('ActorTransitionsProcessor', () => {
  let processor: ActorTransitionsProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = makeProcessor();
    mockPrisma.$transaction.mockImplementation(
      (cb: (tx: any) => Promise<any>) => cb(mockTx),
    );
  });

  it('no hace nada si el actor no tiene lifecycle', async () => {
    mockTx.actor_lifecycle.findFirst.mockResolvedValue(null);

    await processor.process(makeJob());

    expect(mockRules.resolveNextState).not.toHaveBeenCalled();
    expect(mockTx.actor_lifecycle.create).not.toHaveBeenCalled();
  });

  it('no evalua transicion si el estado actual ya es terminal', async () => {
    mockTx.actor_lifecycle.findFirst.mockResolvedValue({
      state: ActorLifecycleState.QUALIFIED,
    });

    await processor.process(makeJob());

    expect(mockRules.resolveNextState).not.toHaveBeenCalled();
    expect(mockTx.actor_lifecycle.create).not.toHaveBeenCalled();
  });

  it('no crea lifecycle si no hay nextState', async () => {
    mockTx.actor_lifecycle.findFirst.mockResolvedValue({
      state: ActorLifecycleState.NEW,
    });
    mockTx.actor_score.findUnique.mockResolvedValue({ score: 10 });
    mockRules.resolveNextState.mockResolvedValue(null);

    await processor.process(makeJob());

    expect(mockRules.resolveNextState).toHaveBeenCalledWith(
      mockTx,
      10,
      ActorLifecycleState.NEW,
    );
    expect(mockTx.actor_lifecycle.create).not.toHaveBeenCalled();
  });

  it('crea un nuevo lifecycle cuando hay cambio de estado', async () => {
    mockTx.actor_lifecycle.findFirst.mockResolvedValue({
      state: ActorLifecycleState.NEW,
    });
    mockTx.actor_score.findUnique.mockResolvedValue({ score: 50 });
    mockRules.resolveNextState.mockResolvedValue(ActorLifecycleState.CHURNED);

    await processor.process(makeJob());

    expect(mockTx.actor_lifecycle.create).toHaveBeenCalledWith({
      data: {
        actor_external_id: 'actor-1',
        state: ActorLifecycleState.CHURNED,
      },
    });
  });
});
