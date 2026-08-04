import { UnauthorizedException } from '@nestjs/common';
import { SimplificaAdminGuard } from './simplifica-admin.guard';
import * as runtimeSecrets from '../runtime-secrets';

const makeContext = (adminToken?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        headers: adminToken ? { 'x-simplifica-admin-token': adminToken } : {},
      }),
    }),
  }) as any;

const makeConfig = (value?: string) => ({
  get: jest.fn().mockReturnValue(value),
});

describe('SimplificaAdminGuard', () => {
  beforeEach(() => {
    jest
      .spyOn(runtimeSecrets, 'getRuntimeSecret')
      .mockRejectedValue(new Error('no vault'));
  });

  afterEach(() => jest.restoreAllMocks());

  it('fail-closed: rechaza cuando SIMPLIFICA_ADMIN_TOKEN no está configurado', async () => {
    const guard = new SimplificaAdminGuard(makeConfig(undefined) as any);
    await expect(guard.canActivate(makeContext('lo-que-sea'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza sin cabecera x-simplifica-admin-token', async () => {
    const guard = new SimplificaAdminGuard(makeConfig('admin-secreto') as any);
    await expect(guard.canActivate(makeContext())).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza con token admin incorrecto', async () => {
    const guard = new SimplificaAdminGuard(makeConfig('admin-secreto') as any);
    await expect(guard.canActivate(makeContext('incorrecto'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('acepta con el token admin correcto', async () => {
    const guard = new SimplificaAdminGuard(makeConfig('admin-secreto') as any);
    expect(await guard.canActivate(makeContext('admin-secreto'))).toBe(true);
  });
});
