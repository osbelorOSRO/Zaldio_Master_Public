import { ConfigService } from '@nestjs/config';
import { MasterDatabaseService } from './master-database.service';

const mockQuery = jest.fn();
const mockEnd = jest.fn();

jest.mock('pg', () => ({
  Pool: jest.fn().mockImplementation(() => ({
    query: mockQuery,
    end: mockEnd,
  })),
}));

describe('MasterDatabaseService', () => {
  const config = {
    get: jest.fn((key: string) =>
      key === 'MASTER_DATABASE_URL' ? 'postgres://master' : undefined,
    ),
  };

  let service: MasterDatabaseService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MasterDatabaseService(config as unknown as ConfigService);
  });

  it('query delega texto y params al pool', async () => {
    mockQuery.mockResolvedValue({ rows: [{ ok: 1 }] });

    await expect(service.query('SELECT 1', ['x'])).resolves.toEqual({
      rows: [{ ok: 1 }],
    });
    expect(mockQuery).toHaveBeenCalledWith('SELECT 1', ['x']);
  });

  it('healthcheck ejecuta SELECT 1', async () => {
    mockQuery.mockResolvedValue({ rows: [] });

    await expect(service.healthcheck()).resolves.toBeUndefined();
    expect(mockQuery).toHaveBeenCalledWith('SELECT 1', []);
  });

  it('onModuleDestroy cierra el pool', async () => {
    mockEnd.mockResolvedValue(undefined);

    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
    expect(mockEnd).toHaveBeenCalledTimes(1);
  });
});
