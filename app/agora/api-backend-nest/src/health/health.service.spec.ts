import { HealthService } from './health.service';

describe('HealthService', () => {
  const health = {
    check: jest.fn(),
  };
  const prismaIndicator = {
    pingCheck: jest.fn(),
  };
  const redisIndicator = {
    isHealthy: jest.fn(),
  };
  const prisma = {};

  let service: HealthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new HealthService(
      health as any,
      prismaIndicator as any,
      redisIndicator as any,
      prisma as any,
    );
  });

  it('check orquesta healthcheck de Prisma y Redis', async () => {
    prismaIndicator.pingCheck.mockResolvedValue({ database: { status: 'up' } });
    redisIndicator.isHealthy.mockResolvedValue({ redis: { status: 'up' } });
    health.check.mockImplementation(
      async (checks: Array<() => Promise<unknown>>) => {
        const results = [];
        for (const run of checks) results.push(await run());
        return { results };
      },
    );

    await expect(service.check()).resolves.toEqual({
      results: [{ database: { status: 'up' } }, { redis: { status: 'up' } }],
    });

    expect(health.check).toHaveBeenCalledTimes(1);
    expect(prismaIndicator.pingCheck).toHaveBeenCalledWith('database', prisma);
    expect(redisIndicator.isHealthy).toHaveBeenCalledWith('redis');
  });
});
