import { IntegrationConfigController } from './integration-config.controller';

describe('IntegrationConfigController', () => {
  const service = {
    listConfigs: jest.fn(),
    getConfig: jest.fn(),
    updateConfig: jest.fn(),
  };

  const controller = new IntegrationConfigController(service as any);

  beforeEach(() => jest.clearAllMocks());

  it('listAll delega al service', async () => {
    service.listConfigs.mockResolvedValue([{ type: 'META' }]);

    await expect(controller.listAll()).resolves.toEqual([{ type: 'META' }]);
    expect(service.listConfigs).toHaveBeenCalledTimes(1);
  });

  it('getOne delega el param type al service', async () => {
    service.getConfig.mockResolvedValue({ type: 'META' });

    await expect(controller.getOne('META' as any)).resolves.toEqual({
      type: 'META',
    });
    expect(service.getConfig).toHaveBeenCalledWith('META');
  });

  it('update delega type y dto al service', async () => {
    service.updateConfig.mockResolvedValue({ type: 'META', enabled: true });

    await expect(
      controller.update('META' as any, { enabled: true } as any),
    ).resolves.toEqual({ type: 'META', enabled: true });
    expect(service.updateConfig).toHaveBeenCalledWith('META', {
      enabled: true,
    });
  });
});
