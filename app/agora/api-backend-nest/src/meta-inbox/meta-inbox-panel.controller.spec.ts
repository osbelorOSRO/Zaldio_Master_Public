import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { MetaInboxPanelController } from './meta-inbox-panel.controller';

describe('MetaInboxPanelController', () => {
  const leadsPipeline = {
    getLeads: jest.fn(),
    getPipeline: jest.fn(),
  };

  const controller = new MetaInboxPanelController(leadsPipeline as any);

  beforeEach(() => jest.clearAllMocks());

  it('declara PanelJwtAuthGuard a nivel controller', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, MetaInboxPanelController),
    ).toEqual([PanelJwtAuthGuard]);
  });

  it('getLeads delega filtros al service', async () => {
    const filters = { status: 'open', limit: 10 } as any;
    leadsPipeline.getLeads.mockResolvedValue({ items: [], total: 0 });

    await expect(controller.getLeads(filters)).resolves.toEqual({
      items: [],
      total: 0,
    });
    expect(leadsPipeline.getLeads).toHaveBeenCalledWith(filters);
  });

  it('getPipeline delega filtros al service', async () => {
    const filters = { flow: 'ventas' } as any;
    leadsPipeline.getPipeline.mockResolvedValue({ stages: [] });

    await expect(controller.getPipeline(filters)).resolves.toEqual({
      stages: [],
    });
    expect(leadsPipeline.getPipeline).toHaveBeenCalledWith(filters);
  });
});
