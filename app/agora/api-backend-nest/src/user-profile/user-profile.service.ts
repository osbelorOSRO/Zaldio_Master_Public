import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import speakeasy from 'speakeasy';
import {
  IMinioGateway,
  MINIO_GATEWAY,
} from '../minio/interfaces/minio-gateway.interface';
import {
  validateStoredMediaFile,
  removeFileQuietly,
} from '../media/media-security';
import { randomUUID } from 'crypto';
import { UserProfileRepository } from './repositories/user-profile.repository';
import { SessionsService } from '../accesos/sessions/sessions.service';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { ChangeMyPasswordDto } from './dto/change-my-password.dto';
import { InitMy2faReconfigureDto } from './dto/init-my-2fa-reconfigure.dto';
import { ConfirmMy2faReconfigureDto } from './dto/confirm-my-2fa-reconfigure.dto';
import { AuditLogService } from '../audit/audit-log.service';

const SELF_SERVICE_2FA_TTL_MS = 15 * 60 * 1000;

@Injectable()
export class UserProfileService {
  constructor(
    private readonly repo: UserProfileRepository,
    @Inject(MINIO_GATEWAY) private readonly minio: IMinioGateway,
    private readonly sessionsService: SessionsService,
    private readonly auditLog: AuditLogService,
  ) {}

  async updateMe(userId: number, data: UpdateMyProfileDto) {
    await this.repo.updatePersonalData(userId, {
      nombre: data.nombre,
      apellido: data.apellido,
      email: data.email,
      telefono: data.telefono,
    });

    await this.auditLog.append({
      actorUserId: userId,
      action: 'user_self_profile_updated',
      entityType: 'user',
      entityId: String(userId),
      metadata: {
        nombre: data.nombre ?? null,
        apellido: data.apellido ?? null,
        email: data.email ?? null,
        telefono: data.telefono ?? null,
      },
    });

    return this.sessionsService.me(userId);
  }

  async changeMyPassword(userId: number, data: ChangeMyPasswordDto) {
    if (data.newPassword !== data.confirmarPassword) {
      throw new BadRequestException('Las contraseñas no coinciden');
    }

    const usuario = await this.repo.findAuthFields(userId);
    if (!usuario?.password) {
      throw new ForbiddenException(
        'Usuario no habilitado para cambiar contraseña',
      );
    }

    const passwordOk = await bcrypt.compare(
      data.currentPassword,
      usuario.password,
    );
    if (!passwordOk) {
      throw new ForbiddenException('La contraseña actual es incorrecta');
    }

    const hashedPassword = await bcrypt.hash(data.newPassword, 10);
    await this.repo.updatePassword(userId, hashedPassword);
    await this.auditLog.append({
      actorUserId: userId,
      action: 'user_self_password_changed',
      entityType: 'user',
      entityId: String(userId),
    });

    return { message: 'Contraseña actualizada correctamente' };
  }

  async initMy2faReconfigure(userId: number, data: InitMy2faReconfigureDto) {
    const usuario = await this.repo.findAuthFields(userId);
    if (!usuario?.password) {
      throw new ForbiddenException(
        'Usuario no habilitado para reconfigurar 2FA',
      );
    }

    const passwordOk = await bcrypt.compare(
      data.currentPassword,
      usuario.password,
    );
    if (!passwordOk) {
      throw new ForbiddenException('La contraseña actual es incorrecta');
    }

    const secret = speakeasy.generateSecret({
      name: `Accesos LTP (${usuario.username})`,
    });

    await this.repo.prepareSelfService2fa(
      userId,
      secret.base32,
      new Date(Date.now() + SELF_SERVICE_2FA_TTL_MS),
    );
    await this.auditLog.append({
      actorUserId: userId,
      action: 'user_self_2fa_reconfigure_started',
      entityType: 'user',
      entityId: String(userId),
    });

    return { otpauth_url: secret.otpauth_url };
  }

  async confirmMy2faReconfigure(
    userId: number,
    data: ConfirmMy2faReconfigureDto,
  ) {
    const usuario = await this.repo.findAuthFields(userId);
    if (!usuario?.mfa_new_secret || !usuario.mfa_reset_expires) {
      throw new ForbiddenException(
        'No existe una reconfiguración 2FA pendiente',
      );
    }
    if (usuario.mfa_reset_expires < new Date()) {
      throw new ForbiddenException('La reconfiguración 2FA pendiente expiró');
    }

    const totpOk = speakeasy.totp.verify({
      secret: usuario.mfa_new_secret,
      encoding: 'base32',
      token: data.totpCode,
    });
    if (!totpOk) {
      throw new ForbiddenException(
        'Código TOTP incorrecto. Asegúrate de haber escaneado el código QR.',
      );
    }

    await this.repo.completeSelfService2fa(userId, usuario.mfa_new_secret);
    await this.auditLog.append({
      actorUserId: userId,
      action: 'user_self_2fa_reconfigured',
      entityType: 'user',
      entityId: String(userId),
    });

    return { message: 'Autenticador 2FA configurado correctamente' };
  }

  getPhotoUrl(userId: number): Promise<string | null> {
    return this.repo.findPhotoUrl(userId);
  }

  async uploadPhoto(
    userId: number,
    file: Express.Multer.File,
  ): Promise<string> {
    let detected;
    try {
      detected = await validateStoredMediaFile(file, ['image']);
    } catch (err) {
      void removeFileQuietly(file.path);
      throw err;
    }

    const ext = detected.extension;
    const filename = `profile/${randomUUID()}.${ext}`;

    let photoUrl: string;
    try {
      photoUrl = await this.minio.uploadFile(
        file.path,
        filename,
        detected.mimeType,
      );
    } finally {
      void removeFileQuietly(file.path);
    }

    if (!photoUrl) throw new BadRequestException('Error al subir la imagen');

    await this.repo.updatePhotoUrl(userId, photoUrl);

    return photoUrl;
  }

  async removePhoto(userId: number): Promise<void> {
    await this.repo.clearPhotoUrl(userId);
  }
}
