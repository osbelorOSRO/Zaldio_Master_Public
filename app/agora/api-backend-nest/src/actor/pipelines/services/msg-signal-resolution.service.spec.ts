import { Test, TestingModule } from '@nestjs/testing';
import { MsgSignalResolutionService } from './msg-signal-resolution.service';
import { MsgDelegationCompletionRepository } from '../repositories/msg-delegation-completion.repository';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { ActorScoringService } from '../../scoring/actor-scoring.service';

const QUEUE_TOKEN = 'BullQueue_q_actor_transitions';

const mockTx = { $queryRaw: jest.fn() };

const mockPrisma = {
  $transaction: jest.fn((cb: (tx: any) => Promise<any>) => cb(mockTx)),
};

const mockScoring = {
  getLifecycleState: jest.fn(),
  applyDeltaIfNew: jest.fn(),
};

const mockQueue = {
  add: jest.fn(),
};

async function buildService(): Promise<MsgSignalResolutionService> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      MsgSignalResolutionService,
      MsgDelegationCompletionRepository,
      { provide: PrismaService, useValue: mockPrisma },
      { provide: ActorScoringService, useValue: mockScoring },
      { provide: QUEUE_TOKEN, useValue: mockQueue },
    ],
  }).compile();

  return module.get(MsgSignalResolutionService);
}

describe('MsgSignalResolutionService', () => {
  let service: MsgSignalResolutionService;

  beforeAll(async () => {
    service = await buildService();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      (cb: (tx: any) => Promise<any>) => cb(mockTx),
    );
    mockQueue.add.mockResolvedValue({ id: 'job-1' });
  });

  it('cierra inline sin scoring cuando no hay señal', async () => {
    const result = await service.resolve({
      externalEventId: 'evt-1',
      actorExternalId: 'actor-1',
      result: { hasSignal: false },
    });

    expect(result).toEqual({
      accepted: true,
      finalizedInline: true,
      hasSignal: false,
      transitionEnqueued: false,
    });
    expect(mockScoring.getLifecycleState).not.toHaveBeenCalled();
    expect(mockQueue.add).not.toHaveBeenCalled();
  });

  it('no encola transición si el actor ya es terminal', async () => {
    mockScoring.getLifecycleState.mockResolvedValue({
      isTerminal: true,
      state: 'QUALIFIED',
    });
    mockTx.$queryRaw.mockResolvedValue([{ delta: 10 }]);

    const result = await service.resolve({
      externalEventId: 'evt-2',
      actorExternalId: 'actor-2',
      result: { hasSignal: true, signalType: 'intent_buy_interest' },
    });

    expect(result).toMatchObject({
      accepted: true,
      finalizedInline: true,
      hasSignal: true,
      transitionEnqueued: false,
      insertedScore: false,
      isTerminal: true,
      lifecycleState: 'QUALIFIED',
    });
    expect(mockScoring.applyDeltaIfNew).not.toHaveBeenCalled();
    expect(mockQueue.add).not.toHaveBeenCalled();
  });

  it('aplica scoring idempotente y encola transición con jobId estable', async () => {
    mockScoring.getLifecycleState.mockResolvedValue({
      isTerminal: false,
      state: 'NEW',
    });
    mockTx.$queryRaw.mockResolvedValue([{ delta: 7 }]);
    mockScoring.applyDeltaIfNew.mockResolvedValue({ inserted: true });

    const result = await service.resolve({
      externalEventId: 'evt-3',
      actorExternalId: 'actor-3',
      result: { hasSignal: true, signalType: 'intent_buy_interest' },
    });

    expect(mockScoring.applyDeltaIfNew).toHaveBeenCalledWith(
      mockTx,
      expect.objectContaining({
        actorExternalId: 'actor-3',
        externalEventId: 'evt-3',
        delta: '7',
        signalType: 'intent_buy_interest',
      }),
    );
    expect(mockQueue.add).toHaveBeenCalledWith(
      'actor.transition.evaluate',
      {
        actorExternalId: 'actor-3',
        triggerExternalEventId: 'evt-3',
      },
      { jobId: 'tr_evt-3' },
    );
    expect(result).toMatchObject({
      accepted: true,
      finalizedInline: true,
      hasSignal: true,
      transitionEnqueued: true,
      insertedScore: true,
      isTerminal: false,
      lifecycleState: 'NEW',
    });
  });

  it('no duplica transición cuando el scoring ya existía por externalEventId', async () => {
    mockScoring.getLifecycleState.mockResolvedValue({
      isTerminal: false,
      state: 'NEW',
    });
    mockTx.$queryRaw.mockResolvedValue([{ delta: 7 }]);
    mockScoring.applyDeltaIfNew.mockResolvedValue({ inserted: false });

    const result = await service.resolve({
      externalEventId: 'evt-4',
      actorExternalId: 'actor-4',
      result: { hasSignal: true, signalType: 'intent_buy_interest' },
    });

    expect(mockQueue.add).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      accepted: true,
      finalizedInline: true,
      hasSignal: true,
      transitionEnqueued: false,
      insertedScore: false,
    });
  });
});
