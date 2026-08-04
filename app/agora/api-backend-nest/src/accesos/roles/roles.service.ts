import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogService } from '../../audit/audit-log.service';
import { RolesRepository, RolRow } from './repositories/roles.repository';

@Injectable()
export class RolesService {
  constructor(
    private readonly repo: RolesRepository,
    private readonly auditLog: AuditLogService,
  ) {}

  private mapRol(r: RolRow) {
    return {
      id: r.id,
      nombre: r.nombre,
      permisos: r.rol_permiso.map((rp) => rp.permiso.id),
      creado_por_username:
        r.usuarios_rol_creado_por_idTousuarios?.username ?? null,
      actualizado_por_username:
        r.usuarios_rol_actualizado_por_idTousuarios?.username ?? null,
      creado_en: r.creado_en,
      actualizado_en: r.actualizado_en,
    };
  }

  async obtenerRoles() {
    const roles = await this.repo.findAll();
    return roles.map(this.mapRol);
  }

  async obtenerRolPorId(id: number) {
    const rol = await this.repo.findById(id);
    if (!rol) throw new NotFoundException('Rol no encontrado');
    return this.mapRol(rol);
  }

  async crearRol(nombre: string, permisos: number[], actorId?: number) {
    if (typeof nombre !== 'string' || nombre.length < 1 || nombre.length > 100)
      throw new BadRequestException('nombre inválido');
    if (
      !Array.isArray(permisos) ||
      permisos.length > 100 ||
      permisos.some((p) => typeof p !== 'number' || !Number.isInteger(p))
    )
      throw new BadRequestException('permisos inválidos');

    const nuevo = await this.repo.create(nombre, permisos, actorId);
    await this.auditLog.append({
      actorUserId: actorId ?? null,
      action: 'role_created',
      entityType: 'role',
      entityId: String(nuevo.id),
      metadata: { nombre, permisos },
    });
    return this.mapRol(nuevo);
  }

  async actualizarRol(
    id: number,
    nombre: string,
    permisos: number[],
    actorId?: number,
  ) {
    if (typeof nombre !== 'string' || nombre.length < 1 || nombre.length > 100)
      throw new BadRequestException('nombre inválido');
    if (
      !Array.isArray(permisos) ||
      permisos.length > 100 ||
      permisos.some((p) => typeof p !== 'number' || !Number.isInteger(p))
    )
      throw new BadRequestException('permisos inválidos');

    await this.repo.deleteRolPermisos(id);
    const actualizado = await this.repo.update(id, nombre, permisos, actorId);
    await this.auditLog.append({
      actorUserId: actorId ?? null,
      action: 'role_updated',
      entityType: 'role',
      entityId: String(id),
      metadata: { nombre, permisos },
    });
    return this.mapRol(actualizado);
  }
}
