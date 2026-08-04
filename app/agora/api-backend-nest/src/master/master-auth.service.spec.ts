import { UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { MasterAuthService } from './master-auth.service';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const makeCache = () => {
  const store = new Map<string, unknown>();
  return {
    get: jest.fn(async <T>(k: string) => store.get(k) as T | undefined),
    set: jest.fn(async <T>(k: string, v: T) => {
      store.set(k, v);
    }),
  };
};

const makeConfig = (overrides: Record<string, string | undefined> = {}) => {
  const values: Record<string, string | undefined> = {
    MASTER_VAULT_JWT_PRIVATE_KEY_PATH: 'master/keys/private',
    MASTER_VAULT_JWT_PUBLIC_KEY_PATH: 'master/keys/public',
    ...overrides,
  };
  return {
    get: jest.fn((key: string) => values[key]),
  };
};

const makeVault = (privKey = privateKey, pubKey = publicKey) => ({
  getSecretKey: jest.fn(async (path: string) =>
    path.includes('private') ? privKey : pubKey,
  ),
});

const makeDenylist = () => ({
  isRevoked: jest.fn().mockResolvedValue(false),
});

describe('MasterAuthService', () => {
  it('firma JWT RS256 sin tenant_id y cachea la private key', async () => {
    const vault = makeVault();
    const cache = makeCache();
    const service = new MasterAuthService(
      vault as any,
      cache as any,
      makeConfig() as any,
      makeDenylist() as any,
    );

    const token1 = await service.firmarToken({ id: 1, rol: 'admin' });
    const token2 = await service.firmarToken({ id: 2, rol: 'operador' });
    const decoded = jwt.decode(token1) as Record<string, unknown>;

    expect(decoded.id).toBe(1);
    expect(decoded.rol).toBe('admin');
    expect(decoded).not.toHaveProperty('tenant_id');
    expect(typeof token2).toBe('string');
    expect(vault.getSecretKey).toHaveBeenCalledTimes(1);
  });

  it('verificarToken devuelve payload valido y consulta denylist por jti', async () => {
    const denylist = makeDenylist();
    const service = new MasterAuthService(
      makeVault() as any,
      makeCache() as any,
      makeConfig() as any,
      denylist as any,
    );
    const token = jwt.sign({ id: 99, rol: 'superadmin' }, privateKey, {
      algorithm: 'RS256',
      jwtid: 'master-jti-1',
    });

    const result = await service.verificarToken(token);

    expect(result.id).toBe(99);
    expect(denylist.isRevoked).toHaveBeenCalledWith('master-jti-1');
  });

  it('rechaza token revocado', async () => {
    const denylist = makeDenylist();
    denylist.isRevoked.mockResolvedValue(true);
    const service = new MasterAuthService(
      makeVault() as any,
      makeCache() as any,
      makeConfig() as any,
      denylist as any,
    );
    const token = jwt.sign({ id: 1 }, privateKey, {
      algorithm: 'RS256',
      jwtid: 'revoked',
    });

    await expect(service.verificarToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('lanza si falta la ruta de vault requerida', async () => {
    const service = new MasterAuthService(
      makeVault() as any,
      makeCache() as any,
      makeConfig({ MASTER_VAULT_JWT_PRIVATE_KEY_PATH: undefined }) as any,
      makeDenylist() as any,
    );

    await expect(service.firmarToken({ id: 1 })).rejects.toThrow(
      'MASTER_VAULT_JWT_PRIVATE_KEY_PATH',
    );
  });
});
