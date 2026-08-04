import { SimplificaPanelControlService } from './panel-control.service';

describe('SimplificaPanelControlService', () => {
  const flowCatalog = {
    findLatestPublishedVersion: jest.fn(),
    countAll: jest.fn(),
  };
  const textCatalog = {
    findLatestPublishedVersion: jest.fn(),
    countAll: jest.fn(),
  };
  const promptCatalog = {
    findLatestPublishedVersion: jest.fn(),
    countAll: jest.fn(),
  };
  const integrationConfigRepo = {
    findAll: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    flowCatalog.findLatestPublishedVersion.mockResolvedValue(2);
    textCatalog.findLatestPublishedVersion.mockResolvedValue(3);
    promptCatalog.findLatestPublishedVersion.mockResolvedValue(4);
    flowCatalog.countAll.mockResolvedValue(5);
    textCatalog.countAll.mockResolvedValue(6);
    promptCatalog.countAll.mockResolvedValue(7);
    integrationConfigRepo.findAll.mockResolvedValue([
      {
        integration_type: 'WHATSAPP',
        simplifica_enabled: true,
        enabled_tramites: ['portabilidad_postpago'],
      },
    ]);
  });

  it('expone estado de SIMPLIFICA por canal', async () => {
    const service = new SimplificaPanelControlService(
      flowCatalog as any,
      textCatalog as any,
      promptCatalog as any,
      integrationConfigRepo as any,
    );

    const result = await service.getSimplificaControl();

    expect(result.channels).toEqual([
      {
        channel: 'WHATSAPP',
        simplifica_enabled: true,
        enabled_tramites: ['portabilidad_postpago'],
        activeThreads: 0,
      },
    ]);
  });
});
