import { EstadisticasController } from './estadisticas.controller';

describe('EstadisticasController', () => {
  const service = {
    getCanales: jest.fn(),
    getFunnel: jest.fn(),
    getLeads: jest.fn(),
    getVentas: jest.fn(),
    getSemanal: jest.fn(),
    getAnuncios: jest.fn(),
    getAgentes: jest.fn(),
    getAvailability: jest.fn(),
  };

  const controller = new EstadisticasController(service as any);

  beforeEach(() => jest.clearAllMocks());

  it('getCanales convierte from/to a Date y delega al service', () => {
    controller.getCanales('2026-07-01', '2026-07-31');

    expect(service.getCanales).toHaveBeenCalledWith(
      new Date('2026-07-01'),
      new Date('2026-07-31'),
    );
  });

  it('getFunnel arma filters y mapea age_range a ageRange', () => {
    controller.getFunnel('2026-07-01', '2026-07-31', 'meta', 'F', '25-34');

    expect(service.getFunnel).toHaveBeenCalledWith({
      from: new Date('2026-07-01'),
      to: new Date('2026-07-31'),
      canal: 'meta',
      sex: 'F',
      ageRange: '25-34',
    });
  });

  it('getAvailability convierte from/to a Date', () => {
    controller.getAvailability('2026-07-01', '2026-07-31');

    expect(service.getAvailability).toHaveBeenCalledWith(
      new Date('2026-07-01'),
      new Date('2026-07-31'),
    );
  });
});
