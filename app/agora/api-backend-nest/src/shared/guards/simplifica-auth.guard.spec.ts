import { UnauthorizedException } from '@nestjs/common';
import { SimplificaAuthGuard } from './simplifica-auth.guard';
import * as runtimeSecrets from '../runtime-secrets';

const makeContext = (token?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        headers: token ? { authorization: `Bearer ${token}` } : {},
      }),
    }),
  }) as any;

const makeConfig = (value?: string) => ({
  get: jest.fn((key: string) =>
    key === 'SIMPLIFICA_SECRET_TOKEN' ? value : undefined,
  ),
});

describe('SimplificaAuthGuard', () => {
  beforeEach(() => {
    jest
      .spyOn(runtimeSecrets, 'getRuntimeSecret')
      .mockRejectedValue(new Error('no vault'));
    jest
      .spyOn(runtimeSecrets, 'getOptionalRuntimeSecret')
      .mockResolvedValue(undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('lanza UnauthorizedException sin token', async () => {
    const guard = new SimplificaAuthGuard(makeConfig('secreto') as any);
    await expect(guard.canActivate(makeContext())).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('lanza UnauthorizedException con token incorrecto', async () => {
    const guard = new SimplificaAuthGuard(makeConfig('secreto') as any);
    await expect(guard.canActivate(makeContext('incorrecto'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('devuelve true con token correcto desde ConfigService', async () => {
    const guard = new SimplificaAuthGuard(makeConfig('secreto') as any);
    expect(await guard.canActivate(makeContext('secreto'))).toBe(true);
  });

  it('lee el bearer compartido desde la ruta Vault de integración', async () => {
    const getRuntimeSecret = jest
      .spyOn(runtimeSecrets, 'getRuntimeSecret')
      .mockImplementation(async (key: string, opts?: { path?: string }) => {
        expect(opts).toEqual({
          path: 'secret/data/dev.local1/agora/simplifica-integration',
        });
        return key === 'SIMPLIFICA_SECRET_TOKEN' ? 'compartido' : '';
      });
    const config = {
      get: jest.fn((key: string) =>
        key === 'SIMPLIFICA_VAULT_INTEGRATION_PATH'
          ? 'secret/data/dev.local1/agora/simplifica-integration'
          : undefined,
      ),
    };
    const guard = new SimplificaAuthGuard(config as any);

    expect(await guard.canActivate(makeContext('compartido'))).toBe(true);
    expect(getRuntimeSecret).toHaveBeenCalledWith('SIMPLIFICA_SECRET_TOKEN', {
      path: 'secret/data/dev.local1/agora/simplifica-integration',
    });
    expect(runtimeSecrets.getOptionalRuntimeSecret).not.toHaveBeenCalled();
  });

  it('consulta el token siguiente en Vault solo cuando la rotación está activa', async () => {
    jest
      .spyOn(runtimeSecrets, 'getRuntimeSecret')
      .mockImplementation(async (key: string, opts?: { path?: string }) => {
        expect(opts).toEqual({
          path: 'secret/data/dev.local1/agora/simplifica-integration',
        });
        return key === 'SIMPLIFICA_SECRET_TOKEN' ? 'viejo' : '';
      });
    const getOptionalRuntimeSecret = jest
      .spyOn(runtimeSecrets, 'getOptionalRuntimeSecret')
      .mockResolvedValue('nuevo');
    const config = {
      get: jest.fn((key: string) =>
        key === 'SIMPLIFICA_VAULT_INTEGRATION_PATH'
          ? 'secret/data/dev.local1/agora/simplifica-integration'
          : key === 'SIMPLIFICA_SECRET_TOKEN_ROTATION_ENABLED'
            ? 'true'
            : undefined,
      ),
    };
    const guard = new SimplificaAuthGuard(config as any);

    expect(await guard.canActivate(makeContext('viejo'))).toBe(true);
    expect(await guard.canActivate(makeContext('nuevo'))).toBe(true);
    expect(getOptionalRuntimeSecret).toHaveBeenCalledWith(
      'SIMPLIFICA_SECRET_TOKEN_NEXT',
      {
        path: 'secret/data/dev.local1/agora/simplifica-integration',
      },
    );
  });

  it('acepta el token siguiente durante una rotación (SIMPLIFICA_SECRET_TOKEN_NEXT)', async () => {
    const config = {
      get: jest.fn((key: string) =>
        key === 'SIMPLIFICA_SECRET_TOKEN'
          ? 'viejo'
          : key === 'SIMPLIFICA_SECRET_TOKEN_NEXT'
            ? 'nuevo'
            : undefined,
      ),
    };
    const guard = new SimplificaAuthGuard(config as any);
    expect(await guard.canActivate(makeContext('viejo'))).toBe(true);
    expect(await guard.canActivate(makeContext('nuevo'))).toBe(true);
    await expect(guard.canActivate(makeContext('otro'))).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
