import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { MasterJtiDenylistService } from './master-jti-denylist.service';
import {
  buildUserFeatures,
  resolveRolPermisos,
} from '../auth/user-access.util';
import { MasterSessionsRepository } from './repositories/master-sessions.repository';

const JWT_TTL_MS = 12 * 60 * 60 * 1000;

export type UsuarioDisponible = {
  id: number;
  username: string;
  nombre: string | null;
  apellido: string | null;
};

/** Fork de SessionsService para master. */
@Injectable()
export class MasterSessionsService {
  private readonly logger = new Logger(MasterSessionsService.name);

  constructor(
    private readonly repo: MasterSessionsRepository,
    private readonly jtiDenylist: MasterJtiDenylistService,
  ) {}

  async me(userId: number) {
    const usuario = await this.repo.findUsuarioConRolPermisos(userId);
    if (!usuario) throw new NotFoundException('Usuario no encontrado');

    const { nombreRol, permisos } = resolveRolPermisos(usuario.rol);
    const features = buildUserFeatures(permisos, nombreRol === 'superadmin');

    return {
      id: usuario.id,
      username: usuario.username,
      nombre: usuario.nombre ?? null,
      apellido: usuario.apellido ?? null,
      email: usuario.email ?? null,
      telefono: usuario.telefono ?? null,
      rol: nombreRol,
      permisos,
      features,
    };
  }

  async registrarSesion(userId: number, ip: string, userAgent: string) {
    await this.repo.createSesion({ usuarioId: userId, ip, userAgent });
    return { ok: true };
  }

  async sesionesActivas(userId: number) {
    await this.actualizarUltimaInteraccion(userId);
    return this.repo.findSesionesActivas(userId);
  }

  async logout(userId: number) {
    await this.actualizarUltimaInteraccion(userId);
    const sesionesActivas = await this.repo.findJtisActivos(userId);
    await this.revocarSesiones(sesionesActivas);
    await this.repo.desactivarSesionesDeUsuario(userId);
    return { message: 'Sesión cerrada' };
  }

  async listarTodasSesionesActivas() {
    const corte = new Date(Date.now() - JWT_TTL_MS);
    const sesiones = await this.repo.findSesionesActivasDesde(corte);
    return sesiones.map((s) => ({
      id: s.id,
      ip: s.ip,
      userAgent: s.userAgent,
      horaLogin: s.horaLogin,
      ultimaInteraccion: s.ultimaInteraccion,
      usuario: {
        id: s.usuarios.id,
        username: s.usuarios.username,
        nombre: s.usuarios.nombre,
        apellido: s.usuarios.apellido,
        rol: s.usuarios.rol?.nombre ?? null,
      },
    }));
  }

  async listarUsuariosDisponibles(): Promise<UsuarioDisponible[]> {
    const corte = new Date(Date.now() - JWT_TTL_MS);
    const sesiones = await this.repo.findSesionesConUsuariosDisponibles(corte);

    const vistos = new Set<number>();
    const usuarios: UsuarioDisponible[] = [];
    for (const sesion of sesiones) {
      const usuario = sesion.usuarios;
      if (!usuario || usuario.cancelado || usuario.bloqueado) continue;
      if (vistos.has(usuario.id)) continue;
      vistos.add(usuario.id);
      usuarios.push({
        id: usuario.id,
        username: usuario.username,
        nombre: usuario.nombre ?? null,
        apellido: usuario.apellido ?? null,
      });
    }

    return usuarios;
  }

  async cerrarSesionAdmin(id: number) {
    if (!Number.isFinite(id) || id < 1)
      throw new ForbiddenException('ID de sesión inválido');
    const sesion = await this.repo.updateSesionActivo(id, false);
    await this.revocarSesiones([sesion]);
    return { ok: true };
  }

  async limpiarSesionesExpiradas(): Promise<void> {
    const corte = new Date(Date.now() - JWT_TTL_MS);
    const { count } = await this.repo.desactivarSesionesExpiradas(corte);
    if (count > 0)
      this.logger.log(`Sesiones expiradas cerradas (master): ${count}`);
  }

  private async actualizarUltimaInteraccion(userId: number) {
    await this.repo
      .actualizarUltimaInteraccion(userId)
      .catch((e: Error) =>
        this.logger.error(
          `Error al actualizar última interacción (master): ${e.message}`,
        ),
      );
  }

  private async revocarSesiones(
    sesiones: Array<{ jti: string | null; jwt_expires_at: Date | null }>,
  ) {
    for (const sesion of sesiones) {
      if (!sesion.jti || !sesion.jwt_expires_at) {
        continue;
      }
      await this.jtiDenylist.revoke(sesion.jti, sesion.jwt_expires_at);
    }
  }
}
