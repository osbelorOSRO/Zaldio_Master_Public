import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/master-client';
import { MasterPrismaService } from '../master-prisma.service';

export const MASTER_ROL_INCLUDE = {
  rol_permiso: { include: { permiso: true } },
  creado_por: true,
  actualizado_por: true,
} as const;

export type MasterRolRow = Prisma.rolGetPayload<{
  include: typeof MASTER_ROL_INCLUDE;
}>;

@Injectable()
export class MasterRolesRepository {
  constructor(private readonly prisma: MasterPrismaService) {}

  findAll(): Promise<MasterRolRow[]> {
    return this.prisma.rol.findMany({ include: MASTER_ROL_INCLUDE });
  }

  findById(id: number): Promise<MasterRolRow | null> {
    return this.prisma.rol.findUnique({
      where: { id },
      include: MASTER_ROL_INCLUDE,
    });
  }

  create(
    nombre: string,
    permisos: number[],
    actorId?: number,
  ): Promise<MasterRolRow> {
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
      include: MASTER_ROL_INCLUDE,
    });
  }

  deleteRolPermisos(rolId: number) {
    return this.prisma.rol_permiso.deleteMany({ where: { rol_id: rolId } });
  }

  update(
    id: number,
    nombre: string,
    permisos: number[],
    actorId?: number,
  ): Promise<MasterRolRow> {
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
      include: MASTER_ROL_INCLUDE,
    });
  }
}
