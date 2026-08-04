import { MasterHealthController } from './master-health.controller';

describe('MasterHealthController', () => {
  const db = {
    healthcheck: jest.fn(),
  };

  const controller = new MasterHealthController(db as any);

  beforeEach(() => jest.clearAllMocks());

  it('ping devuelve ok true', () => {
    expect(controller.ping()).toEqual({ ok: true });
  });

  it('pingDb ejecuta healthcheck y devuelve ok true', async () => {
    db.healthcheck.mockResolvedValue(undefined);

    await expect(controller.pingDb()).resolves.toEqual({ ok: true });
    expect(db.healthcheck).toHaveBeenCalledTimes(1);
  });
});
