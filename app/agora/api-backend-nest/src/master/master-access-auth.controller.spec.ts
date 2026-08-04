import { ConfigService } from '@nestjs/config';
import { MasterAccessAuthController } from './master-access-auth.controller';
import { setPanelAuthCookie } from '../auth/panel-auth-cookie';

jest.mock('../auth/panel-auth-cookie', () => ({
  setPanelAuthCookie: jest.fn(),
}));

describe('MasterAccessAuthController', () => {
  const service = {
    login: jest.fn(),
    registrarUsuario: jest.fn(),
    resetPassword: jest.fn(),
    setup2FAInit: jest.fn(),
    setup2FAConfirmar: jest.fn(),
  };
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'NODE_ENV') return 'test';
      if (key === 'PANEL_AUTH_COOKIE_DOMAIN') return 'example.com';
      return undefined;
    }),
  };

  const controller = new MasterAccessAuthController(
    service as any,
    config as unknown as ConfigService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('login delega credenciales, oculta token y setea cookie', async () => {
    const req = {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest-test' },
    } as any;
    const res = {} as any;
    service.login.mockResolvedValue({
      token: 'jwt-token',
      usuario: { id: 1, username: 'obeltran' },
    });

    await expect(
      controller.login(
        {
          username: 'obeltran',
          password: 'Pass1234',
          token_2fa: '123456',
        } as any,
        req,
        res,
      ),
    ).resolves.toEqual({
      usuario: { id: 1, username: 'obeltran' },
    });

    expect(service.login).toHaveBeenCalledWith(
      'obeltran',
      'Pass1234',
      '123456',
      '127.0.0.1',
      'jest-test',
    );
    expect(setPanelAuthCookie).toHaveBeenCalledWith(
      res,
      'jwt-token',
      'test',
      'example.com',
    );
  });

  it('registrarUsuario delega payload al service', async () => {
    service.registrarUsuario.mockResolvedValue({ message: 'ok' });

    await expect(
      controller.registrarUsuario({
        username: 'newuser',
        invitationToken: 'INV-1',
        password: 'Pass1234',
        confirmarPassword: 'Pass1234',
      } as any),
    ).resolves.toEqual({ message: 'ok' });

    expect(service.registrarUsuario).toHaveBeenCalledWith(
      'newuser',
      'INV-1',
      'Pass1234',
      'Pass1234',
    );
  });

  it('resetPassword delega payload al service', async () => {
    service.resetPassword.mockResolvedValue({ message: 'ok' });

    await expect(
      controller.resetPassword({
        username: 'obeltran',
        resetToken: 'RST-1',
        newPassword: 'NewPass1',
        confirmarPassword: 'NewPass1',
      } as any),
    ).resolves.toEqual({ message: 'ok' });

    expect(service.resetPassword).toHaveBeenCalledWith(
      'obeltran',
      'RST-1',
      'NewPass1',
      'NewPass1',
    );
  });

  it('setup2FAInit delega payload al service', async () => {
    service.setup2FAInit.mockResolvedValue({ secret: 'ABC' });

    await expect(
      controller.setup2FAInit({
        username: 'obeltran',
        password: 'Pass1234',
        bypassToken: 'BYP-1',
      } as any),
    ).resolves.toEqual({ secret: 'ABC' });

    expect(service.setup2FAInit).toHaveBeenCalledWith(
      'obeltran',
      'Pass1234',
      'BYP-1',
    );
  });

  it('setup2FAConfirmar delega payload al service', async () => {
    service.setup2FAConfirmar.mockResolvedValue({ message: 'ok' });

    await expect(
      controller.setup2FAConfirmar({
        username: 'obeltran',
        bypassToken: 'BYP-1',
        totpCode: '654321',
      } as any),
    ).resolves.toEqual({ message: 'ok' });

    expect(service.setup2FAConfirmar).toHaveBeenCalledWith(
      'obeltran',
      'BYP-1',
      '654321',
    );
  });
});
