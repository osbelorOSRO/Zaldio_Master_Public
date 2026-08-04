import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import speakeasy from 'speakeasy';
import { MasterAuthAuditLogService } from './master-auth-audit-log.service';
import { generarTokenUnico, expiracionEn } from '../accesos/shared/token-utils';
import { Prisma } from '../generated/master-client';
import { MasterUsersRepository } from './repositories/master-users.repository';

function calcularEstado(u: {
  bloqueado: boolean;
  password: string | null;
  invitation_token: string | null;
  invitation_expires_at: Date | null;
  mfa_bypass_token: string | null;
  reset_token: string | null;
}): string {
  if (u.bloqueado) return 'bloqueado';
  if (!u.password) {
    if (!u.invitation_token) return 'sin_invitacion';
    if (u.invitation_expires_at && u.invitation_expires_at < new Date())
      return 'invitacion_expirada';
    return 'preregistrado';
  }
  if (u.mfa_bypass_token) return 'reset_2fa';
  if (u.reset_token) return 'reset_contraseña';
  return 'activo';
}

function checkGuarda(
  id: number,
  usuario: { protegido: boolean },
  selfId?: number,
  bypassProtection = false,
): void {
  if (selfId && id === selfId)
    throw new ForbiddenException(
      'No puedes realizar esta acción sobre tu propia cuenta',
    );
  if (!bypassProtection && usuario.protegido)
    throw new ForbiddenException(
      'Este usuario está protegido y no puede ser modificado',
    );
}

type UsuarioRow = {
  id: number;
  username: string;
  nombre: string | null;
  apellido: string | null;
  run: string | null;
  telefono: string | null;
  email: string | null;
  creado_en: Date | null;
  actualizado_en: Date | null;
  rol: { id: number; nombre: string } | null;
  creado_por: { username: string } | null;
  actualizado_por: { username: string } | null;
};

function mapUsuarioRow(u: UsuarioRow) {
  return {
    id: u.id,
    username: u.username,
    nombre: u.nombre,
    apellido: u.apellido,
    run: u.run,
    telefono: u.telefono,
    email: u.email,
    creado_en: u.creado_en,
    actualizado_en: u.actualizado_en,
    creado_por_username: u.creado_por?.username ?? null,
    actualizado_por_username: u.actualizado_por?.username ?? null,
    rol: u.rol ? { id: u.rol.id, nombre: u.rol.nombre } : null,
    oficina: null as null,
  };
}

/** Fork de UsersService para master. Sin phone-access: es un concepto de WhatsApp de tenant, no aplica a master. */
@Injectable()
export class MasterUsersService {
  constructor(
    private readonly repo: MasterUsersRepository,
    private readonly auditLog: MasterAuthAuditLogService,
  ) {}

  async preregistrarUsuario(
    username: string,
    rolId: number,
    actorId: number | null,
  ) {
    if (!username || !rolId)
      throw new BadRequestException(
        'Faltan campos obligatorios (username y rolId)',
      );
    if (typeof username !== 'string' || username.length > 100)
      throw new BadRequestException('username inválido');

    const { plain, hash } = await generarTokenUnico();

    try {
      await this.repo.runInTransaction(async (tx) => {
        const rol = await this.repo.findRolByIdInTx(tx, Number(rolId));
        if (!rol) throw new BadRequestException('Rol no válido');

        const existente = await this.repo.findUsuarioByUsernameInTx(
          tx,
          username,
        );
        if (existente) {
          const msg = existente.cancelado
            ? 'Ese nombre de usuario no está disponible'
            : 'Ya existe un usuario activo con ese nombre de usuario';
          throw new ConflictException(msg);
        }

        await this.repo.createUsuarioInTx(tx, {
          username,
          password: '',
          token_2fa: '',
          nombre: '',
          apellido: '',
          run: '',
          telefono: '',
          email: '',
          invitation_token: hash,
          invitation_expires_at: expiracionEn(24),
          invitation_attempts: 0,
          rol: { connect: { id: Number(rolId) } },
          creado_en: new Date(),
          actualizado_en: new Date(),
          ...(actorId && {
            creado_por: { connect: { id: actorId } },
            actualizado_por: { connect: { id: actorId } },
          }),
        });
        await this.auditLog.append(
          {
            actorUserId: actorId,
            action: 'user_preregistered',
            entityType: 'user',
            entityId: username,
            metadata: { username, rolId },
          },
          tx,
        );
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Ese nombre de usuario no está disponible');
      }
      throw err;
    }

    return {
      message: 'Usuario preregistrado correctamente',
      invitationToken: plain,
      expiresAt: expiracionEn(24).toISOString(),
    };
  }

  async obtenerUsuarios() {
    const usuarios = await this.repo.findAllActivos();
    return usuarios.map((u) => ({
      ...mapUsuarioRow(u),
      estado: calcularEstado(u),
    }));
  }

  async actualizarUsuario(
    id: number,
    data: {
      nombre?: string | null;
      apellido?: string | null;
      run?: string | null;
      email?: string | null;
      telefono?: string | null;
      rolId?: number | null;
      rol?: { id: number } | null;
    },
    actorId?: number | null,
  ) {
    const isOptionalString = (v: unknown, max: number) =>
      v === undefined ||
      v === null ||
      (typeof v === 'string' && v.length <= max);
    if (
      !isOptionalString(data.nombre, 120) ||
      !isOptionalString(data.apellido, 120) ||
      !isOptionalString(data.run, 20) ||
      !isOptionalString(data.email, 200) ||
      !isOptionalString(data.telefono, 30)
    ) {
      throw new BadRequestException('Datos inválidos');
    }

    const datosActualizados: Prisma.usuariosUpdateInput = {
      nombre: data.nombre,
      apellido: data.apellido,
      run: data.run,
      email: data.email,
      telefono: data.telefono,
    };
    const rolId = data.rolId ?? data.rol?.id;
    if (rolId !== undefined && rolId !== null) {
      datosActualizados.rol = { connect: { id: Number(rolId) } };
    }

    const u = await this.repo.updateUsuario(id, datosActualizados);
    await this.auditLog.append({
      actorUserId: actorId,
      action: 'user_updated',
      entityType: 'user',
      entityId: String(id),
      metadata: {
        nombre: data.nombre ?? null,
        apellido: data.apellido ?? null,
        run: data.run ?? null,
        email: data.email ?? null,
        telefono: data.telefono ?? null,
        rolId: rolId ?? null,
      },
    });
    return mapUsuarioRow(u);
  }

  async adminResetPassword(
    id: number,
    selfId?: number,
    bypassProtection = false,
  ) {
    const usuario = await this.repo.findUsuarioResumen(id);
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    checkGuarda(id, usuario, selfId, bypassProtection);
    if (!usuario.password)
      throw new BadRequestException(
        'El usuario aún no ha completado el registro',
      );

    const { plain, hash } = await generarTokenUnico();
    await this.repo.setResetToken(id, hash, expiracionEn(24));
    await this.auditLog.append({
      actorUserId: selfId ?? null,
      action: 'user_password_reset_issued',
      entityType: 'user',
      entityId: String(id),
    });
    return {
      message: 'Token de reset generado',
      resetToken: plain,
      expiresAt: expiracionEn(24).toISOString(),
    };
  }

  async reset2FA(id: number, selfId?: number, bypassProtection = false) {
    const usuario = await this.repo.findUsuarioResumen(id);
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    checkGuarda(id, usuario, selfId, bypassProtection);
    if (!usuario.password)
      throw new BadRequestException(
        'El usuario aún no ha completado el registro',
      );

    const { plain, hash } = await generarTokenUnico();
    const newSecret = speakeasy.generateSecret({
      name: `Agora Master (${usuario.username})`,
    });
    await this.repo.setMfaResetFields(id, {
      hash,
      secretBase32: newSecret.base32,
      expiresAt: expiracionEn(24),
    });
    await this.auditLog.append({
      actorUserId: selfId ?? null,
      action: 'user_2fa_reset_issued',
      entityType: 'user',
      entityId: String(id),
    });
    return {
      message: 'Token de reset 2FA generado',
      bypassToken: plain,
      expiresAt: expiracionEn(24).toISOString(),
    };
  }

  async desbloquear(id: number, selfId?: number, bypassProtection = false) {
    const usuario = await this.repo.findUsuarioBloqueoFields(id);
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    checkGuarda(id, usuario, selfId, bypassProtection);
    await this.repo.clearBloqueo(id);
    await this.auditLog.append({
      actorUserId: selfId ?? null,
      action: 'user_unblocked',
      entityType: 'user',
      entityId: String(id),
    });
    return { message: 'Cuenta desbloqueada' };
  }

  async regenerarInvitacion(
    id: number,
    selfId?: number,
    bypassProtection = false,
  ) {
    const usuario = await this.repo.findUsuarioInvitacionFields(id);
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    checkGuarda(id, usuario, selfId, bypassProtection);
    if (usuario.password)
      throw new BadRequestException('El usuario ya está registrado');

    const { plain, hash } = await generarTokenUnico();
    await this.repo.setInvitacion(id, hash, expiracionEn(24));
    await this.auditLog.append({
      actorUserId: selfId ?? null,
      action: 'user_invitation_regenerated',
      entityType: 'user',
      entityId: String(id),
    });
    return {
      message: 'Invitación regenerada',
      invitationToken: plain,
      expiresAt: expiracionEn(24).toISOString(),
    };
  }

  async cancelarPreregistro(id: number, selfId?: number) {
    const usuario = await this.repo.findUsuarioInvitacionFields(id);
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    checkGuarda(id, usuario, selfId);
    if (usuario.password)
      throw new BadRequestException(
        'No se puede cancelar un usuario ya registrado',
      );

    await this.repo.cancelarPreregistro(id);
    await this.auditLog.append({
      actorUserId: selfId ?? null,
      action: 'user_preregistration_cancelled',
      entityType: 'user',
      entityId: String(id),
    });
    return { message: 'Preregistro cancelado' };
  }
}
