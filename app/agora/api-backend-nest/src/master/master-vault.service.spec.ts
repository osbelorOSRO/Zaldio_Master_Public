import { ConfigService } from '@nestjs/config';
import { MasterVaultService } from './master-vault.service';

jest.mock('node-vault', () =>
  jest.fn().mockImplementation(() => ({
    approleLogin: jest.fn().mockResolvedValue({
      auth: { client_token: 'test-token', lease_duration: 3600 },
    }),
    read: jest.fn().mockResolvedValue({
      data: { data: { key: 'pem-key-data' } },
    }),
    write: jest.fn().mockResolvedValue(undefined),
    token: 'test-token',
  })),
);

function makeConfig(overrides: Record<string, string> = {}): ConfigService {
  const env: Record<string, string> = {
    MASTER_VAULT_ROLE_ID: 'role-id',
    MASTER_VAULT_SECRET_ID: 'secret-id',
    VAULT_ADDR: 'http://vault:8200',
    ...overrides,
  };
  return { get: (key: string) => env[key] } as unknown as ConfigService;
}

describe('MasterVaultService', () => {
  it('está definido', () => {
    const svc = new MasterVaultService(makeConfig());
    expect(svc).toBeDefined();
  });

  it('getSecretField autentica con Vault y devuelve el campo', async () => {
    const svc = new MasterVaultService(makeConfig());
    const result = await svc.getSecretField(
      'secret/data/master/keys/private',
      'key',
    );
    expect(result).toBe('pem-key-data');
  });

  it('getSecretKey llama a getSecretField con el campo "key"', async () => {
    const svc = new MasterVaultService(makeConfig());
    const spy = jest.spyOn(svc, 'getSecretField').mockResolvedValue('pem-key');
    const result = await svc.getSecretKey('secret/data/master/keys/public');
    expect(spy).toHaveBeenCalledWith('secret/data/master/keys/public', 'key');
    expect(result).toBe('pem-key');
  });

  it('lanza si MASTER_VAULT_ROLE_ID no está definido', async () => {
    const svc = new MasterVaultService(
      makeConfig({ MASTER_VAULT_ROLE_ID: undefined as unknown as string }),
    );
    await expect(svc.getSecretField('any/path', 'key')).rejects.toThrow(
      'MASTER_VAULT_ROLE_ID',
    );
  });

  it('writeSecret autentica con Vault y escribe el secreto', async () => {
    const svc = new MasterVaultService(makeConfig());
    await expect(
      svc.writeSecret('secret/data/master/bootstrap/superadmin-invitation', {
        token: 'abc123',
      }),
    ).resolves.toBeUndefined();
  });
});
