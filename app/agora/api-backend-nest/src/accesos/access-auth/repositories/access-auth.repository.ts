import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

@Injectable()
export class AccessAuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  findUsuarioConRolPermisosByUsername(username: string) {
    return this.prisma.usuarios.findUnique({
      where: { username },
      include: {
        rol_usuarios_rol_idTorol: {
          include: { rol_permiso: { include: { permiso: true } } },
        },
      },
    });
  }

  clearLoginAttempts(username: string) {
    return this.prisma.usuarios.update({
      where: { username },
      data: { login_attempts: 0 },
    });
  }

  createSesionEnTx(
    tx: Prisma.TransactionClient,
    input: {
      usuarioId: number;
      ip: string;
      userAgent: string;
      jti: string;
      jwtExpiresAt: Date;
    },
  ) {
    return tx.sesion.create({
      data: {
        usuarioId: input.usuarioId,
        ip: input.ip,
        userAgent: input.userAgent,
        horaLogin: new Date(),
        ultimaInteraccion: new Date(),
        activo: true,
        jti: input.jti,
        jwt_expires_at: input.jwtExpiresAt,
      },
    });
  }

  findUsuarioByUsername(username: string) {
    return this.prisma.usuarios.findUnique({ where: { username } });
  }

  incrementInvitationAttempts(username: string) {
    return this.prisma.usuarios.update({
      where: { username },
      data: { invitation_attempts: { increment: 1 } },
    });
  }

  completeRegistration(
    username: string,
    input: { hashedPassword: string; token2faSecret: string },
  ) {
    return this.prisma.usuarios.update({
      where: { username },
      data: {
        password: input.hashedPassword,
        token_2fa: input.token2faSecret,
        invitation_token: null,
        invitation_expires_at: null,
        invitation_attempts: 0,
      },
    });
  }

  findUsuarioResetFields(username: string) {
    return this.prisma.usuarios.findUnique({
      where: { username },
      select: { id: true, reset_token: true, reset_token_expires: true },
    });
  }

  completePasswordReset(id: number, hashedPassword: string) {
    return this.prisma.usuarios.update({
      where: { id },
      data: {
        password: hashedPassword,
        reset_token: null,
        reset_token_expires: null,
        login_attempts: 0,
        bloqueado: false,
      },
    });
  }

  findUsuario2FAInitFields(username: string) {
    return this.prisma.usuarios.findUnique({
      where: { username },
      select: {
        id: true,
        password: true,
        mfa_bypass_token: true,
        mfa_new_secret: true,
        mfa_reset_expires: true,
      },
    });
  }

  findUsuario2FAConfirmFields(username: string) {
    return this.prisma.usuarios.findUnique({
      where: { username },
      select: {
        id: true,
        mfa_bypass_token: true,
        mfa_new_secret: true,
        mfa_reset_expires: true,
      },
    });
  }

  complete2FASetup(id: number, newSecret: string) {
    return this.prisma.usuarios.update({
      where: { id },
      data: {
        token_2fa: newSecret,
        mfa_bypass_token: null,
        mfa_new_secret: null,
        mfa_reset_expires: null,
        login_attempts: 0,
        bloqueado: false,
      },
    });
  }

  incrementLoginAttempts(username: string) {
    return this.prisma.usuarios.update({
      where: { username },
      data: { login_attempts: { increment: 1 } },
      select: { login_attempts: true },
    });
  }

  blockUser(username: string) {
    return this.prisma.usuarios.update({
      where: { username },
      data: { bloqueado: true, bloqueado_en: new Date() },
    });
  }
}
