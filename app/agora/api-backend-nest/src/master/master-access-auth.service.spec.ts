import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { MasterAccessAuthService } from './master-access-auth.service';

jest.mock('bcryptjs', () => ({
  __esModule: true,
  default: { compare: jest.fn(), hash: jest.fn() },
  compare: jest.fn(),
  hash: jest.fn(),
}));

jest.mock('speakeasy', () => ({
  __esModule: true,
  default: {
    totp: { verify: jest.fn() },
    generateSecret: jest.fn(),
    otpauthURL: jest.fn(),
  },
  totp: { verify: jest.fn() },
  generateSecret: jest.fn(),
  otpauthURL: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const speakeasy = require('speakeasy');

describe('MasterAccessAuthService', () => {
  const repo = {
    findUsuarioConRolPermisosByUsername: jest.fn(),
    findUsuarioByUsername: jest.fn(),
    clearLoginAttempts: jest.fn(),
    incrementLoginAttempts: jest.fn(),
    blockUser: jest.fn(),
    runInTransaction: jest.fn(),
    createSesionEnTx: jest.fn(),
    incrementInvitationAttempts: jest.fn(),
    completeRegistration: jest.fn(),
  };
  const authService = {
    firmarTokenConMetadata: jest.fn(),
  };
  const auditLog = {
    append: jest.fn(),
  };

  let service: MasterAccessAuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    repo.runInTransaction.mockImplementation(async (cb: any) => cb({}));
    auditLog.append.mockResolvedValue(undefined);
    service = new MasterAccessAuthService(
      repo as any,
      authService as any,
      auditLog as any,
    );
  });

  it('login rechaza usuario inexistente y audita fallo', async () => {
    repo.findUsuarioConRolPermisosByUsername.mockResolvedValue(null);

    await expect(
      service.login('ghost', 'pass', '123456', '127.0.0.1', 'jest'),
    ).rejects.toThrow(UnauthorizedException);

    expect(auditLog.append).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'login_failed',
        metadata: expect.objectContaining({ reason: 'user_not_found' }),
      }),
    );
  });

  it('login exitoso limpia intentos, firma token y registra sesion', async () => {
    repo.findUsuarioConRolPermisosByUsername.mockResolvedValue({
      id: 1,
      username: 'obeltran',
      nombre: 'Osbel',
      apellido: 'Beltran',
      email: 'o@test.com',
      password: 'hashed',
      token_2fa: 'SECRET',
      cancelado: false,
      bloqueado: false,
      rol: {
        nombre: 'superadmin',
        rol_permiso: [{ permiso: { nombre: 'gestionar_usuarios' } }],
      },
    });
    bcrypt.default.compare.mockResolvedValue(true);
    speakeasy.default.totp.verify.mockReturnValue(true);
    authService.firmarTokenConMetadata.mockResolvedValue({
      token: 'jwt-token',
      jti: 'jti-1',
      expiresAt: new Date('2030-01-01T00:00:00.000Z'),
    });

    const result = await service.login(
      'obeltran',
      'pass',
      '123456',
      '127.0.0.1',
      'jest',
    );

    expect(result.token).toBe('jwt-token');
    expect(result.usuario.rol).toBe('superadmin');
    expect(repo.clearLoginAttempts).toHaveBeenCalledWith('obeltran');
    expect(repo.createSesionEnTx).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        usuarioId: 1,
        jti: 'jti-1',
      }),
    );
  });

  it('login incrementa intentos y bloquea cuando alcanza el maximo', async () => {
    repo.findUsuarioConRolPermisosByUsername.mockResolvedValue({
      id: 1,
      username: 'obeltran',
      password: 'hashed',
      token_2fa: 'SECRET',
      cancelado: false,
      bloqueado: false,
      rol: null,
    });
    bcrypt.default.compare.mockResolvedValue(false);
    repo.incrementLoginAttempts.mockResolvedValue({ login_attempts: 5 });

    await expect(
      service.login('obeltran', 'bad', '123456', '127.0.0.1', 'jest'),
    ).rejects.toThrow(UnauthorizedException);

    expect(repo.incrementLoginAttempts).toHaveBeenCalledWith('obeltran');
    expect(repo.blockUser).toHaveBeenCalledWith('obeltran');
  });

  it('registrarUsuario valida passwords y rechaza invitacion expirada', async () => {
    await expect(
      service.registrarUsuario('u', 'tok', 'a', 'b'),
    ).rejects.toThrow(BadRequestException);

    repo.findUsuarioByUsername.mockResolvedValue({
      password: null,
      invitation_token: 'hashed',
      invitation_expires_at: new Date(Date.now() - 1000),
      invitation_attempts: 0,
    });

    await expect(
      service.registrarUsuario('u', 'tok', 'pass', 'pass'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('registrarUsuario completa registro cuando la invitacion es valida', async () => {
    repo.findUsuarioByUsername.mockResolvedValue({
      password: null,
      invitation_token: 'hashed',
      invitation_expires_at: new Date(Date.now() + 60_000),
      invitation_attempts: 0,
    });
    bcrypt.default.compare.mockResolvedValue(true);
    bcrypt.default.hash.mockResolvedValue('hashed-pass');
    speakeasy.default.generateSecret.mockReturnValue({
      base32: 'BASE32',
      otpauth_url: 'otpauth://master',
    });

    const result = await service.registrarUsuario('u', 'tok', 'pass', 'pass');

    expect(repo.completeRegistration).toHaveBeenCalledWith('u', {
      hashedPassword: 'hashed-pass',
      token2faSecret: 'BASE32',
    });
    expect(result.secret_base32).toBe('BASE32');
  });
});
