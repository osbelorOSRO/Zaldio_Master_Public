import { SimplificaCallbackRetryService } from './evaluation-callback-retry.service';
import { SIMPLIFICA_CALLBACK_RETRY_JOB_NAME } from '../constants/reconcile.constants';

function makeService(configOverrides: Record<string, unknown> = {}) {
  const callbackRepo = {
    recordDeliveryFailure: jest.fn(),
  };
  const config = {
    get: jest.fn((key: string) => configOverrides[key]),
  };
  const recoveryQueue = {
    add: jest.fn(),
  };

  const service = new SimplificaCallbackRetryService(
    callbackRepo as any,
    config as any,
    recoveryQueue as any,
  );

  return { service, callbackRepo, config, recoveryQueue };
}

describe('SimplificaCallbackRetryService', () => {
  it('registra la falla y agenda el próximo intento como job de un solo tiro con delay derivado de next_attempt_at', async () => {
    const { service, callbackRepo, recoveryQueue } = makeService();
    const nextAttemptAt = new Date(Date.now() + 15_000);
    callbackRepo.recordDeliveryFailure.mockResolvedValue({
      callbackId: 'cb-1',
      commercialCheckId: 'cc-1',
      status: 'failed',
      attempts: 1,
      nextAttemptAt,
    });

    await service.scheduleRetry('cb-1');

    expect(callbackRepo.recordDeliveryFailure).toHaveBeenCalledWith('cb-1', {
      baseBackoffMs: expect.any(Number),
      maxBackoffMs: expect.any(Number),
      maxAttempts: expect.any(Number),
    });
    expect(recoveryQueue.add).toHaveBeenCalledWith(
      SIMPLIFICA_CALLBACK_RETRY_JOB_NAME,
      { commercialCheckId: 'cc-1' },
      expect.objectContaining({
        jobId: 'cc-1:callback-retry:1',
        attempts: 1,
      }),
    );
    const delayMs = (recoveryQueue.add as jest.Mock).mock.calls[0][2].delay;
    expect(delayMs).toBeGreaterThan(0);
    expect(delayMs).toBeLessThanOrEqual(15_000);
  });

  it('agotados los intentos (dead_letter) no agenda nada más', async () => {
    const { service, recoveryQueue, callbackRepo } = makeService();
    callbackRepo.recordDeliveryFailure.mockResolvedValue({
      callbackId: 'cb-1',
      commercialCheckId: 'cc-1',
      status: 'dead_letter',
      attempts: 10,
      nextAttemptAt: new Date(),
    });

    await service.scheduleRetry('cb-1');

    expect(recoveryQueue.add).not.toHaveBeenCalled();
  });

  it('si el registro ya estaba delivered/dead_letter (otro camino ganó primero), no agenda nada', async () => {
    const { service, recoveryQueue, callbackRepo } = makeService();
    callbackRepo.recordDeliveryFailure.mockResolvedValue(null);

    await service.scheduleRetry('cb-1');

    expect(recoveryQueue.add).not.toHaveBeenCalled();
  });

  it('usa el backoff configurado via env en vez de los defaults', async () => {
    const { service, callbackRepo } = makeService({
      SIMPLIFICA_RECONCILE_CALLBACK_BACKOFF_BASE_MS: 1000,
      SIMPLIFICA_RECONCILE_CALLBACK_BACKOFF_MAX_MS: 60000,
      SIMPLIFICA_RECONCILE_CALLBACK_MAX_ATTEMPTS: 5,
    });
    callbackRepo.recordDeliveryFailure.mockResolvedValue({
      callbackId: 'cb-1',
      commercialCheckId: 'cc-1',
      status: 'failed',
      attempts: 1,
      nextAttemptAt: new Date(Date.now() + 1000),
    });

    await service.scheduleRetry('cb-1');

    expect(callbackRepo.recordDeliveryFailure).toHaveBeenCalledWith('cb-1', {
      baseBackoffMs: 1000,
      maxBackoffMs: 60000,
      maxAttempts: 5,
    });
  });
});
