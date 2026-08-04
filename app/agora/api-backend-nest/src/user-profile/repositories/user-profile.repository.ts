import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class UserProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPhotoUrl(userId: number): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<{ photo_url: string | null }[]>`
      SELECT photo_url FROM usuarios WHERE id = ${userId} LIMIT 1
    `;
    return rows[0]?.photo_url ?? null;
  }

  updatePersonalData(
    userId: number,
    data: {
      nombre?: string;
      apellido?: string;
      email?: string;
      telefono?: string;
    },
  ): Promise<void> {
    const payload: Prisma.usuariosUpdateInput = {};

    if (data.nombre !== undefined) payload.nombre = data.nombre;
    if (data.apellido !== undefined) payload.apellido = data.apellido;
    if (data.email !== undefined) payload.email = data.email;
    if (data.telefono !== undefined) payload.telefono = data.telefono;

    return this.prisma.usuarios
      .update({
        where: { id: userId },
        data: payload,
      })
      .then(() => undefined);
  }

  findAuthFields(userId: number) {
    return this.prisma.usuarios.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        password: true,
        token_2fa: true,
        mfa_new_secret: true,
        mfa_reset_expires: true,
      },
    });
  }

  async updatePassword(userId: number, hashedPassword: string): Promise<void> {
    await this.prisma.usuarios.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        reset_token: null,
        reset_token_expires: null,
        login_attempts: 0,
        bloqueado: false,
      },
    });
  }

  async prepareSelfService2fa(
    userId: number,
    secretBase32: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.usuarios.update({
      where: { id: userId },
      data: {
        mfa_new_secret: secretBase32,
        mfa_bypass_token: null,
        mfa_reset_expires: expiresAt,
      },
    });
  }

  async completeSelfService2fa(
    userId: number,
    newSecret: string,
  ): Promise<void> {
    await this.prisma.usuarios.update({
      where: { id: userId },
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

  async updatePhotoUrl(userId: number, photoUrl: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE usuarios SET photo_url = ${photoUrl} WHERE id = ${userId}
    `;
  }

  async clearPhotoUrl(userId: number): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE usuarios SET photo_url = NULL WHERE id = ${userId}
    `;
  }
}
