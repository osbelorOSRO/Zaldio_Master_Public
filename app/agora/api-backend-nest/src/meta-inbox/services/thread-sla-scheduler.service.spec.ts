import { Job } from 'bullmq';
import { ThreadSlaSchedulerService } from './thread-sla-scheduler.service';

const sessionIdWithColons =
  'BAILEYS:WHATSAPP:56927096297@s.whatsapp.net:9360166cddd4d40b094da12f';

const settings = {
  businessHours: [],
  queueWarningMinutes: 10,
  queueCriticalMinutes: 20,
} as any;

function makeService() {
  const queue = { add: jest.fn().mockResolvedValue(undefined) };
  const service = new ThreadSlaSchedulerService(queue as any);
  return { service, queue };
}

/**
 * Corre la validación REAL de BullMQ (`Job.prototype.validateOptions`,
 * bullmq/dist/cjs/classes/job.js) sobre un jobId — no una reimplementación
 * propia de la regla. Es la misma función que `queue.add()` invoca antes de
 * escribir el job; si esto no tira, BullMQ tampoco tiraría "Custom Id
 * cannot contain :" para este jobId.
 */
function assertBullmqAcceptsJobId(jobId: string): void {
  const fakeJob = { opts: { jobId }, name: 'queue.sla.crossing' };
  expect(() =>
    (Job.prototype as any).validateOptions.call(fakeJob, { data: '' }),
  ).not.toThrow();
}

describe('ThreadSlaSchedulerService — jobId nunca contiene ":" (BullMQ lo rechaza salvo con exactamente 2)', () => {
  it('scheduleForThread: sessionId con muchos ":" no rompe queue.add y el jobId queda sin ":"', async () => {
    const { service, queue } = makeService();

    await service.scheduleForThread(
      {
        sessionId: sessionIdWithColons,
        attentionMode: 'HUMAN',
        assignedUserId: null,
        queueEnteredAt: new Date(),
      },
      settings,
    );

    expect(queue.add).toHaveBeenCalled();
    for (const call of queue.add.mock.calls) {
      const jobId = call[2].jobId as string;
      expect(jobId).not.toContain(':');
      assertBullmqAcceptsJobId(jobId);
    }
  });

  it('scheduleForThread: el jobId es determinístico para el mismo episodio (idempotencia intacta)', async () => {
    const { service, queue } = makeService();
    const queueEnteredAt = new Date('2026-07-28T00:00:00.000Z');

    await service.scheduleForThread(
      {
        sessionId: sessionIdWithColons,
        attentionMode: 'HUMAN',
        assignedUserId: null,
        queueEnteredAt,
      },
      settings,
    );
    const firstJobIds = queue.add.mock.calls.map((c) => c[2].jobId);
    queue.add.mockClear();

    await service.scheduleForThread(
      {
        sessionId: sessionIdWithColons,
        attentionMode: 'HUMAN',
        assignedUserId: null,
        queueEnteredAt,
      },
      settings,
    );
    const secondJobIds = queue.add.mock.calls.map((c) => c[2].jobId);

    expect(secondJobIds).toEqual(firstJobIds);
  });

  it('addRescheduleJob: sessionId con ":" no rompe queue.add y el jobId queda sin ":"', async () => {
    const { service, queue } = makeService();

    await service.addRescheduleJob(
      {
        sessionId: sessionIdWithColons,
        level: 'warning',
        queueEnteredAtMs: 1785200000000,
      },
      new Date(Date.now() + 60_000),
    );

    expect(queue.add).toHaveBeenCalledTimes(1);
    const jobId = queue.add.mock.calls[0][2].jobId as string;
    expect(jobId).not.toContain(':');
    assertBullmqAcceptsJobId(jobId);
  });

  it('scheduleForThread: no rompe el flujo aunque queue.add falle (comportamiento previo intacto)', async () => {
    const { service, queue } = makeService();
    queue.add.mockRejectedValue(new Error('boom'));

    await expect(
      service.scheduleForThread(
        {
          sessionId: sessionIdWithColons,
          attentionMode: 'HUMAN',
          assignedUserId: null,
          queueEnteredAt: new Date(),
        },
        settings,
      ),
    ).resolves.toBeUndefined();
  });

  it('scheduleForThread: no encola nada si el hilo no está en cola humana sin asignar', async () => {
    const { service, queue } = makeService();

    await service.scheduleForThread(
      {
        sessionId: sessionIdWithColons,
        attentionMode: 'HUMAN',
        assignedUserId: 42,
        queueEnteredAt: new Date(),
      },
      settings,
    );

    expect(queue.add).not.toHaveBeenCalled();
  });
});
