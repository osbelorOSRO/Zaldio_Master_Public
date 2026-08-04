import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

export const ROL_INCLUDE = {
  rol_permiso: { include: { permiso: true } },
  usuarios_rol_creado_por_idTousuarios: true,
  usuarios_rol_actualizado_por_idTousuarios: true,
} as const;

export type RolRow = Prisma.rolGetPayload<{ include: typeof ROL_INCLUDE }>;

@Injectable()
export class RolesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<RolRow[]> {
    return this.prisma.rol.findMany({ include: ROL_INCLUDE });
  }

  findById(id: number): Promise<RolRow | null> {
    return this.prisma.rol.findUnique({ where: { id }, include: ROL_INCLUDE });
  }

  create(
    nombre: string,
    permisos: number[],
    actorId?: number,
  ): Promise<RolRow> {
    return this.prisma.rol.create({
      data: {
        nombre,
        creado_por_id: actorId ?? undefined,
        actualizado_por_id: actorId ?? undefined,
        rol_permiso: {
          create: permisos.map((permisoId) => ({
            permiso: { connect: { id: permisoId } },
          })),
        },
      },
      include: ROL_INCLUDE,
    });
  }

  deleteRolPermisos(rolId: number): Promise<Prisma.BatchPayload> {
    return this.prisma.rol_permiso.deleteMany({ where: { rol_id: rolId } });
  }

  update(
    id: number,
    nombre: string,
    permisos: number[],
    actorId?: number,
  ): Promise<RolRow> {
    return this.prisma.rol.update({
      where: { id },
      data: {
        nombre,
        actualizado_por_id: actorId ?? undefined,
        rol_permiso: {
          create: permisos.map((permisoId) => ({
            permiso: { connect: { id: permisoId } },
          })),
        },
      },
      include: ROL_INCLUDE,
    });
  }
}
