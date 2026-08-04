import { SimplificaV1Controller } from './simplifica-v1.controller';

describe('SimplificaV1Controller — canonical outbox', () => {
  const outbox = {
    claim: jest.fn(),
    complete: jest.fn(),
  };

  const controller = new SimplificaV1Controller(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    outbox as any,
  );

  beforeEach(() => jest.clearAllMocks());

  it('claims ready rows with the worker lease configuration', () => {
    outbox.claim.mockResolvedValue([]);

    void controller.claimOutbox({ limit: 20, staleInFlightSeconds: 30 });

    expect(outbox.claim).toHaveBeenCalledWith(20, 30);
  });

  it('completes a claimed action without changing its idempotency identity', () => {
    outbox.complete.mockResolvedValue(undefined);

    void controller.completeOutbox({
      actionId: 'cd9fc9b7-0b64-459f-89d4-96b9d0c9a60e',
      status: 'failed',
      nextAttemptAt: '2026-07-26T12:00:00.000Z',
    });

    expect(outbox.complete).toHaveBeenCalledWith(
      'cd9fc9b7-0b64-459f-89d4-96b9d0c9a60e',
      'failed',
      '2026-07-26T12:00:00.000Z',
    );
  });
});
