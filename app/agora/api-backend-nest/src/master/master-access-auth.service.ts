import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import speakeasy from 'speakeasy';
import { MasterAuthService } from './master-auth.service';
import { MasterAuthAuditLogService } from './master-auth-audit-log.service';
import {
  buildUserFeatures,
  resolveRolPermisos,
} from '../auth/user-access.util';
import { MasterAccessAuthRepository } from './repositories/master-access-auth.repository';

const MAX_LOGIN_ATTEMPTS = 5;
const MAX_INVITATION_ATTEMPTS = 5;

/** Fork de AccessAuthService para master: BD, firma de JWT y auditoría propias. */
@Injectable()
export class MasterAccessAuthService {
  private readonly logger = new Logger(MasterAccessAuthService.name);

  constructor(
    private readonly repo: MasterAccessAuthRepository,
    private readonly authService: MasterAuthService,
    private readonly auditLog: MasterAuthAuditLogService,
  ) {}

  async login(
    username: string,
    password: string,
    token_2fa: string,
    ip: string,
    userAgent: string,
  ) {
    const usuario =
      await this.repo.findUsuarioConRolPermisosByUsername(username);

    if (!usuario) {
      await this.auditLog.append({
        action: 'login_failed',
        entityType: 'auth',
        metadata: { username, reason: 'user_not_found', ip, userAgent },
      });
      throw new UnauthorizedException('Credenciales incorrectas');
    }
    if (usuario.cancelado) {
      await this.auditLog.append({
        actorUserId: usuario.id,
        action: 'login_failed',
        entityType: 'auth',
        entityId: String(usuario.id),
        metadata: { username, reason: 'user_cancelled', ip, userAgent },
      });
      throw new UnauthorizedException('Credenciales incorrectas');
    }
    if (usuario.bloqueado)
      await this.auditLog.append({
        actorUserId: usuario.id,
        action: 'login_failed',
        entityType: 'auth',
        entityId: String(usuario.id),
        metadata: { username, reason: 'user_blocked', ip, userAgent },
      });
    if (usuario.bloqueado)
      throw new ForbiddenException(
        'Cuenta bloqueada. Contacta al administrador del sistema.',
      );

    const claveOk = await bcrypt.compare(password, usuario.password);
    if (!claveOk) {
      await this.registrarIntentoFallido(username);
      await this.auditLog.append({
        actorUserId: usuario.id,
        action: 'login_failed',
        entityType: 'auth',
        entityId: String(usuario.id),
        metadata: { username, reason: 'bad_password', ip, userAgent },
      });
      throw new UnauthorizedException('Credenciales incorrectas');
    }

    const verificado = speakeasy.totp.verify({
      secret: usuario.token_2fa,
      encoding: 'base32',
      token: token_2fa,
    });
    if (!verificado) {
      await this.registrarIntentoFallido(username);
      await this.auditLog.append({
        actorUserId: usuario.id,
        action: 'login_failed',
        entityType: 'auth',
        entityId: String(usuario.id),
        metadata: { username, reason: 'bad_2fa', ip, userAgent },
      });
      throw new UnauthorizedException('Token 2FA inválido');
    }

    await this.repo.clearLoginAttempts(username);

    const { nombreRol, permisos } = resolveRolPermisos(usuario.rol);
    const isSuperadmin = nombreRol === 'superadmin';
    const features = buildUserFeatures(permisos, isSuperadmin);

    const signedToken = await this.authService.firmarTokenConMetadata({
      id: usuario.id,
      username: usuario.username,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      email: usuario.email,
      rol: nombreRol,
      permisos,
      features,
    });

    await this.repo
      .runInTransaction(async (tx) => {
        await this.repo.createSesionEnTx(tx, {
          usuarioId: usuario.id,
          ip,
          userAgent,
          jti: signedToken.jti,
          jwtExpiresAt: signedToken.expiresAt,
        });
        await this.auditLog.append(
          {
            actorUserId: usuario.id,
            action: 'login_succeeded',
            entityType: 'auth_session',
            entityId: signedToken.jti,
            metadata: { username, ip, userAgent },
          },
          tx,
        );
      })
      .catch((e: Error) =>
        this.logger.error(`Error registrando sesión (master): ${e.message}`),
      );

    return {
      token: signedToken.token,
      usuario: {
        id: usuario.id,
        username: usuario.username,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        email: usuario.email,
        rol: nombreRol,
        permisos,
      },
    };
  }

  async registrarUsuario(
    username: string,
    invitationToken: string,
    password: string,
    confirmarPassword: string,
  ) {
    if (password !== confirmarPassword)
      throw new BadRequestException('Las contraseñas no coinciden');

    const usuario = await this.repo.findUsuarioByUsername(username);
    if (!usuario) throw new ForbiddenException('Invitación no válida');
    if (usuario.password)
      throw new BadRequestException('El usuario ya está registrado');
    if (!usuario.invitation_token || !usuario.invitation_expires_at)
      throw new ForbiddenException(
        'Invitación no válida. Contacta al administrador.',
      );
    if (usuario.invitation_expires_at < new Date())
      throw new ForbiddenException(
        'La invitación ha expirado. Contacta al administrador.',
      );
    if (usuario.invitation_attempts >= MAX_INVITATION_ATTEMPTS)
      throw new ForbiddenException(
        'Invitación bloqueada por intentos fallidos. Contacta al administrador.',
      );

    const tokenOk = await bcrypt.compare(
      invitationToken,
      usuario.invitation_token,
    );
    if (!tokenOk) {
      await this.repo.incrementInvitationAttempts(username);
      throw new ForbiddenException('Código de invitación incorrecto');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const secret = speakeasy.generateSecret({
      name: `Agora Master (${username})`,
    });

    await this.repo.completeRegistration(username, {
      hashedPassword,
      token2faSecret: secret.base32,
    });

    return {
      message: 'Usuario registrado correctamente',
      secret_otpauth_url: secret.otpauth_url,
      secret_base32: secret.base32,
    };
  }

  async resetPassword(
    username: string,
    resetToken: string,
    newPassword: string,
    confirmarPassword: string,
  ) {
    if (newPassword !== confirmarPassword)
      throw new BadRequestException('Las contraseñas no coinciden');

    const usuario = await this.repo.findUsuarioResetFields(username);
    if (!usuario || !usuario.reset_token || !usuario.reset_token_expires)
      throw new ForbiddenException('Token de reset no válido');
    if (usuario.reset_token_expires < new Date())
      throw new ForbiddenException(
        'El token de reset ha expirado. Contacta al administrador.',
      );

    const tokenOk = await bcrypt.compare(resetToken, usuario.reset_token);
    if (!tokenOk) throw new ForbiddenException('Token de reset incorrecto');

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.repo.completePasswordReset(usuario.id, hashedPassword);

    return { message: 'Contraseña actualizada correctamente' };
  }

  async setup2FAInit(username: string, password: string, bypassToken: string) {
    const usuario = await this.repo.findUsuario2FAInitFields(username);

    if (!usuario || !usuario.password)
      throw new ForbiddenException('Credenciales inválidas');
    if (
      !usuario.mfa_bypass_token ||
      !usuario.mfa_new_secret ||
      !usuario.mfa_reset_expires
    )
      throw new ForbiddenException('Token de reset 2FA no válido');
    if (usuario.mfa_reset_expires < new Date())
      throw new ForbiddenException(
        'El token de reset 2FA ha expirado. Contacta al administrador.',
      );

    const claveOk = await bcrypt.compare(password, usuario.password);
    if (!claveOk) throw new ForbiddenException('Credenciales inválidas');

    const tokenOk = await bcrypt.compare(bypassToken, usuario.mfa_bypass_token);
    if (!tokenOk) throw new ForbiddenException('Token de reset 2FA incorrecto');

    const otpauthUrl = speakeasy.otpauthURL({
      secret: usuario.mfa_new_secret,
      label: `Agora Master (${username})`,
      encoding: 'base32',
    });
    return { otpauth_url: otpauthUrl };
  }

  async setup2FAConfirmar(
    username: string,
    bypassToken: string,
    totpCode: string,
  ) {
    const usuario = await this.repo.findUsuario2FAConfirmFields(username);

    if (
      !usuario ||
      !usuario.mfa_bypass_token ||
      !usuario.mfa_new_secret ||
      !usuario.mfa_reset_expires
    )
      throw new ForbiddenException('Token de reset 2FA no válido');
    if (usuario.mfa_reset_expires < new Date())
      throw new ForbiddenException('El token de reset 2FA ha expirado');

    const tokenOk = await bcrypt.compare(bypassToken, usuario.mfa_bypass_token);
    if (!tokenOk) throw new ForbiddenException('Token de reset 2FA incorrecto');

    const totpOk = speakeasy.totp.verify({
      secret: usuario.mfa_new_secret,
      encoding: 'base32',
      token: totpCode,
    });
    if (!totpOk)
      throw new ForbiddenException(
        'Código TOTP incorrecto. Asegúrate de haber escaneado el código QR.',
      );

    await this.repo.complete2FASetup(usuario.id, usuario.mfa_new_secret);

    return { message: 'Autenticador 2FA configurado correctamente' };
  }

  private async registrarIntentoFallido(username: string): Promise<void> {
    const updated = await this.repo.incrementLoginAttempts(username);
    if (updated.login_attempts >= MAX_LOGIN_ATTEMPTS) {
      await this.repo.blockUser(username);
    }
  }
}
