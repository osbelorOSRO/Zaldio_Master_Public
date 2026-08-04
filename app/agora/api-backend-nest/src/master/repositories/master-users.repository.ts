import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/master-client';
import { MasterPrismaService } from '../master-prisma.service';

export const MASTER_USUARIO_INCLUDE = {
  rol: true,
  creado_por: { select: { username: true } },
  actualizado_por: { select: { username: true } },
} as const;

@Injectable()
export class MasterUsersRepository {
  constructor(private readonly prisma: MasterPrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  findRolByIdInTx(tx: Prisma.TransactionClient, id: number) {
    return tx.rol.findUnique({ where: { id } });
  }

  findUsuarioByUsernameInTx(tx: Prisma.TransactionClient, username: string) {
    return tx.usuarios.findUnique({ where: { username } });
  }

  createUsuarioInTx(
    tx: Prisma.TransactionClient,
    data: Prisma.usuariosCreateInput,
  ) {
    return tx.usuarios.create({ data });
  }

  findAllActivos() {
    return this.prisma.usuarios.findMany({
      where: { cancelado: false },
      omit: { token_2fa: true, mfa_new_secret: true },
      include: MASTER_USUARIO_INCLUDE,
    });
  }

  updateUsuario(id: number, data: Prisma.usuariosUpdateInput) {
    return this.prisma.usuarios.update({
      where: { id },
      data,
      omit: {
        password: true,
        token_2fa: true,
        reset_token: true,
        invitation_token: true,
        mfa_bypass_token: true,
        mfa_new_secret: true,
      },
      include: MASTER_USUARIO_INCLUDE,
    });
  }

  findUsuarioResumen(id: number) {
    return this.prisma.usuarios.findUnique({
      where: { id },
      select: { id: true, username: true, password: true, protegido: true },
    });
  }

  findUsuarioBloqueoFields(id: number) {
    return this.prisma.usuarios.findUnique({
      where: { id },
      select: { id: true, bloqueado: true, protegido: true },
    });
  }

  findUsuarioInvitacionFields(id: number) {
    return this.prisma.usuarios.findUnique({
      where: { id },
      select: { id: true, password: true, protegido: true },
    });
  }

  setResetToken(id: number, hash: string, expiresAt: Date) {
    return this.prisma.usuarios.update({
      where: { id },
      data: { reset_token: hash, reset_token_expires: expiresAt },
    });
  }

  setMfaResetFields(
    id: number,
    input: { hash: string; secretBase32: string; expiresAt: Date },
  ) {
    return this.prisma.usuarios.update({
      where: { id },
      data: {
        mfa_bypass_token: input.hash,
        mfa_new_secret: input.secretBase32,
        mfa_reset_expires: input.expiresAt,
      },
    });
  }

  clearBloqueo(id: number) {
    return this.prisma.usuarios.update({
      where: { id },
      data: { bloqueado: false, login_attempts: 0, bloqueado_en: null },
    });
  }

  setInvitacion(id: number, hash: string, expiresAt: Date) {
    return this.prisma.usuarios.update({
      where: { id },
      data: {
        invitation_token: hash,
        invitation_expires_at: expiresAt,
        invitation_attempts: 0,
      },
    });
  }

  cancelarPreregistro(id: number) {
    return this.prisma.usuarios.update({
      where: { id },
      data: {
        cancelado: true,
        invitation_token: null,
        invitation_expires_at: null,
        invitation_attempts: 0,
      },
    });
  }
}
