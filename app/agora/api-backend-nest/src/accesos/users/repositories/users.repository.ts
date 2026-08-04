import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

export const USUARIO_INCLUDE = {
  rol_usuarios_rol_idTorol: true,
  usuarios_usuarios_creado_por_idTousuarios: { select: { username: true } },
  usuarios_usuarios_actualizado_por_idTousuarios: {
    select: { username: true },
  },
} as const;

export type UserPhoneAccessRow = {
  phone: string;
  label: string | null;
};

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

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
      include: USUARIO_INCLUDE,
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
      include: USUARIO_INCLUDE,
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

  findUsuarioId(id: number) {
    return this.prisma.usuarios.findUnique({
      where: { id },
      select: { id: true },
    });
  }

  findPhoneAccess(userId: number): Promise<UserPhoneAccessRow[]> {
    return this.prisma.$queryRawUnsafe<UserPhoneAccessRow[]>(
      `SELECT
         phone,
         label
       FROM user_phone_access
       WHERE user_id = $1
       ORDER BY phone ASC`,
      userId,
    );
  }

  deletePhoneAccessInTx(tx: Prisma.TransactionClient, userId: number) {
    return tx.$executeRawUnsafe(
      `DELETE FROM user_phone_access WHERE user_id = $1`,
      userId,
    );
  }

  insertPhoneAccessInTx(
    tx: Prisma.TransactionClient,
    userId: number,
    phone: string,
    label: string | null,
  ) {
    return tx.$executeRawUnsafe(
      `INSERT INTO user_phone_access (user_id, phone, label, updated_at)
       VALUES ($1, $2, $3, now())`,
      userId,
      phone,
      label,
    );
  }
}
