import { SimplificaOutboxRepository } from './outbox.repository';

describe('SimplificaOutboxRepository', () => {
  const prisma = {
    $executeRawUnsafe: jest.fn(),
    $transaction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$executeRawUnsafe.mockResolvedValue(1);
  });

  it('casts status consistently when completing an in-flight outbox action', async () => {
    const repo = new SimplificaOutboxRepository(prisma as any);
    const nextAttemptAt = new Date('2026-07-26T12:00:00.000Z');

    await repo.complete(
      'cd9fc9b7-0b64-459f-89d4-96b9d0c9a60e',
      'failed',
      nextAttemptAt,
    );

    const [sql, actionId, status, nextAttempt] =
      prisma.$executeRawUnsafe.mock.calls[0];
    expect(sql).toContain('status = $2::varchar');
    expect(sql).toContain("WHEN $2::varchar = 'delivered'");
    expect(actionId).toBe('cd9fc9b7-0b64-459f-89d4-96b9d0c9a60e');
    expect(status).toBe('failed');
    expect(nextAttempt).toBe(nextAttemptAt);
  });
});
