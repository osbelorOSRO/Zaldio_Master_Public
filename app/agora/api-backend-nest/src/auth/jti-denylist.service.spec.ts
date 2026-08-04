import { JtiDenylistService } from './jti-denylist.service';

describe('JtiDenylistService', () => {
  const cache = {
    set: jest.fn(),
    get: jest.fn(),
  };

  let service: JtiDenylistService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new JtiDenylistService(cache as any);
  });

  it('revoke guarda el jti con TTL positivo', async () => {
    const expiresAt = new Date(Date.now() + 2200);

    await service.revoke('abc', expiresAt);

    expect(cache.set).toHaveBeenCalledWith(
      'auth:jwt:denylist:abc',
      '1',
      expect.any(Number),
    );
    expect((cache.set.mock.calls[0] as any[])[2]).toBeGreaterThan(0);
  });

  it('revoke no persiste si el jti viene vacio', async () => {
    await service.revoke('', new Date(Date.now() + 5000));
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('revoke no persiste si el token ya expiro', async () => {
    await service.revoke('abc', new Date(Date.now() - 1000));
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('isRevoked devuelve true cuando Redis responde 1', async () => {
    cache.get.mockResolvedValue('1');

    await expect(service.isRevoked('abc')).resolves.toBe(true);
    expect(cache.get).toHaveBeenCalledWith('auth:jwt:denylist:abc');
  });

  it('isRevoked devuelve false cuando no hay jti', async () => {
    await expect(service.isRevoked('')).resolves.toBe(false);
    expect(cache.get).not.toHaveBeenCalled();
  });

  it('isRevoked falla abierto cuando Redis lanza error', async () => {
    cache.get.mockRejectedValue(new Error('redis down'));

    await expect(service.isRevoked('abc')).resolves.toBe(false);
  });
});
