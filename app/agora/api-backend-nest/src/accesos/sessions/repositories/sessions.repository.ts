import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';

@Injectable()
export class SessionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUsuarioConRolPermisos(userId: number) {
    return this.prisma.usuarios.findUnique({
      where: { id: userId },
      include: {
        rol_usuarios_rol_idTorol: {
          include: { rol_permiso: { include: { permiso: true } } },
        },
      },
    });
  }

  createSesion(data: { usuarioId: number; ip: string; userAgent: string }) {
    return this.prisma.sesion.create({
      data: {
        usuarioId: data.usuarioId,
        ip: data.ip,
        userAgent: data.userAgent,
        horaLogin: new Date(),
        ultimaInteraccion: new Date(),
        activo: true,
      },
    });
  }

  findSesionesActivas(userId: number) {
    return this.prisma.sesion.findMany({
      where: { usuarioId: userId, activo: true },
      orderBy: { horaLogin: 'desc' },
    });
  }

  findJtisActivos(userId: number) {
    return this.prisma.sesion.findMany({
      where: { usuarioId: userId, activo: true },
      select: { jti: true, jwt_expires_at: true },
    });
  }

  desactivarSesionesDeUsuario(userId: number) {
    return this.prisma.sesion.updateMany({
      where: { usuarioId: userId, activo: true },
      data: { activo: false },
    });
  }

  findSesionesActivasDesde(corte: Date) {
    return this.prisma.sesion.findMany({
      where: { activo: true, horaLogin: { gte: corte } },
      orderBy: { ultimaInteraccion: 'desc' },
      include: {
        usuarios: {
          select: {
            id: true,
            username: true,
            nombre: true,
            apellido: true,
            rol_usuarios_rol_idTorol: { select: { nombre: true } },
          },
        },
      },
    });
  }

  findSesionesConUsuariosDisponibles(corte: Date) {
    return this.prisma.sesion.findMany({
      where: { activo: true, horaLogin: { gte: corte } },
      orderBy: [{ ultimaInteraccion: 'desc' }, { horaLogin: 'desc' }],
      include: {
        usuarios: {
          select: {
            id: true,
            username: true,
            nombre: true,
            apellido: true,
            cancelado: true,
            bloqueado: true,
          },
        },
      },
    });
  }

  updateSesionActivo(id: number, activo: boolean) {
    return this.prisma.sesion.update({ where: { id }, data: { activo } });
  }

  desactivarSesionesExpiradas(corte: Date) {
    return this.prisma.sesion.updateMany({
      where: { activo: true, horaLogin: { lt: corte } },
      data: { activo: false },
    });
  }

  actualizarUltimaInteraccion(userId: number) {
    return this.prisma.sesion.updateMany({
      where: { usuarioId: userId, activo: true },
      data: { ultimaInteraccion: new Date() },
    });
  }
}
