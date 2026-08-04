import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class TenantAuthBootstrapRepository {
  constructor(private readonly prisma: PrismaService) {}

  findPermisoIdByNombre(nombre: string) {
    return this.prisma.permiso.findFirst({
      where: { nombre },
      select: { id: true },
    });
  }

  createPermiso(nombre: string) {
    return this.prisma.permiso.create({
      data: { nombre },
      select: { id: true },
    });
  }

  findRolIdByNombre(nombre: string) {
    return this.prisma.rol.findFirst({
      where: { nombre },
      select: { id: true },
    });
  }

  createRol(nombre: string) {
    return this.prisma.rol.create({
      data: { nombre },
      select: { id: true },
    });
  }

  findRolPermiso(rolId: number, permisoId: number) {
    return this.prisma.rol_permiso.findFirst({
      where: { rol_id: rolId, permiso_id: permisoId },
      select: { rol_id: true, permiso_id: true },
    });
  }

  createRolPermiso(rolId: number, permisoId: number) {
    return this.prisma.rol_permiso.create({
      data: { rol_id: rolId, permiso_id: permisoId },
    });
  }

  findRolePermissionsByNames(roleId: number, names: readonly string[]) {
    return this.prisma.rol_permiso.findMany({
      where: {
        rol_id: roleId,
        permiso: { nombre: { in: [...names] } },
      },
      select: {
        permiso_id: true,
        permiso: { select: { nombre: true } },
      },
    });
  }

  deleteRolePermissions(roleId: number, permisoIds: number[]) {
    return this.prisma.rol_permiso.deleteMany({
      where: {
        rol_id: roleId,
        permiso_id: { in: permisoIds },
      },
    });
  }

  findAnySuperadmin(roleId: number) {
    return this.prisma.usuarios.findFirst({
      where: { rol_id: roleId, cancelado: false },
      select: { id: true, username: true },
    });
  }

  findUsuarioBootstrapFields(username: string) {
    return this.prisma.usuarios.findUnique({
      where: { username },
      select: {
        id: true,
        password: true,
        rol_id: true,
        invitation_token: true,
        invitation_expires_at: true,
        protegido: true,
        cancelado: true,
      },
    });
  }

  createSuperadminUsuario(input: {
    username: string;
    roleId: number;
    invitationHash: string;
    invitationExpiresAt: Date;
  }) {
    return this.prisma.usuarios.create({
      data: {
        username: input.username,
        password: '',
        token_2fa: '',
        rol_id: input.roleId,
        nombre: '',
        apellido: '',
        run: '',
        telefono: '',
        email: '',
        invitation_token: input.invitationHash,
        invitation_expires_at: input.invitationExpiresAt,
        invitation_attempts: 0,
        login_attempts: 0,
        bloqueado: false,
        cancelado: false,
        protegido: true,
        creado_en: new Date(),
        actualizado_en: new Date(),
      },
    });
  }

  reinviteSuperadminUsuario(
    id: number,
    input: {
      roleId: number;
      invitationHash: string;
      invitationExpiresAt: Date;
    },
  ) {
    return this.prisma.usuarios.update({
      where: { id },
      data: {
        rol_id: input.roleId,
        invitation_token: input.invitationHash,
        invitation_expires_at: input.invitationExpiresAt,
        invitation_attempts: 0,
        login_attempts: 0,
        bloqueado: false,
        bloqueado_en: null,
        cancelado: false,
        protegido: true,
        actualizado_en: new Date(),
      },
    });
  }

  reaffirmSuperadminUsuario(id: number, roleId: number) {
    return this.prisma.usuarios.update({
      where: { id },
      data: {
        rol_id: roleId,
        protegido: true,
        cancelado: false,
        actualizado_en: new Date(),
      },
    });
  }
}
