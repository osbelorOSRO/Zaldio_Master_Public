import { BadRequestException } from '@nestjs/common';
import { UserProfileService } from './user-profile.service';
import { UserProfileRepository } from './repositories/user-profile.repository';
import { PrismaService } from '../database/prisma/prisma.service';

jest.mock('../media/media-security', () => ({
  validateStoredMediaFile: jest.fn(),
  removeFileQuietly: jest.fn(),
}));
jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));
jest.mock('speakeasy', () => ({
  generateSecret: jest.fn(),
  totp: { verify: jest.fn() },
}));

import {
  validateStoredMediaFile,
  removeFileQuietly,
} from '../media/media-security';
import bcrypt from 'bcryptjs';
import speakeasy from 'speakeasy';

const mockValidate = validateStoredMediaFile as jest.Mock;
const mockRemove = removeFileQuietly as jest.Mock;
const mockBcryptCompare = bcrypt.compare as jest.Mock;
const mockBcryptHash = bcrypt.hash as jest.Mock;
const mockGenerateSecret = speakeasy.generateSecret as jest.Mock;
const mockTotpVerify = speakeasy.totp.verify as jest.Mock;

function buildService(
  overrides: {
    queryRaw?: jest.Mock;
    executeRaw?: jest.Mock;
    uploadFile?: jest.Mock;
    findUnique?: jest.Mock;
    update?: jest.Mock;
    me?: jest.Mock;
    append?: jest.Mock;
  } = {},
) {
  const mockPrisma = {
    $queryRaw: overrides.queryRaw ?? jest.fn(),
    $executeRaw: overrides.executeRaw ?? jest.fn().mockResolvedValue(1),
    usuarios: {
      findUnique: overrides.findUnique ?? jest.fn().mockResolvedValue(null),
      update: overrides.update ?? jest.fn().mockResolvedValue({ id: 1 }),
    },
  } as unknown as PrismaService;

  const mockMinio = {
    uploadFile: overrides.uploadFile ?? jest.fn(),
  };

  const mockSessions = {
    me: overrides.me ?? jest.fn().mockResolvedValue({ id: 1 }),
  };
  const mockAudit = {
    append: overrides.append ?? jest.fn().mockResolvedValue(undefined),
  };

  const svc = new UserProfileService(
    new UserProfileRepository(mockPrisma),
    mockMinio as any,
    mockSessions as any,
    mockAudit as any,
  );
  return { svc, mockPrisma, mockMinio, mockSessions, mockAudit };
}

function fakeFile(path = '/tmp/test.jpg'): Express.Multer.File {
  return {
    path,
    filename: 'test.jpg',
    fieldname: 'photo',
    originalname: 'photo.jpg',
    encoding: '7bit',
    mimetype: 'image/jpeg',
    size: 1024,
    destination: '/tmp',
    buffer: Buffer.alloc(0),
    stream: null as any,
  };
}

describe('UserProfileService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('updateMe', () => {
    it('actualiza solo campos personales y devuelve el perfil recalculado', async () => {
      const update = jest.fn().mockResolvedValue({ id: 9 });
      const me = jest.fn().mockResolvedValue({ id: 9, nombre: 'Juan' });
      const { svc } = buildService({ update, me });

      const result = await svc.updateMe(9, {
        nombre: 'Juan',
        email: 'juan@test.cl',
      });

      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 9 },
          data: { nombre: 'Juan', email: 'juan@test.cl' },
        }),
      );
      expect(me).toHaveBeenCalledWith(9);
      expect(result).toEqual({ id: 9, nombre: 'Juan' });
    });
  });

  describe('changeMyPassword', () => {
    it('valida contraseña actual, actualiza hash y audita', async () => {
      mockBcryptCompare.mockResolvedValue(true);
      mockBcryptHash.mockResolvedValue('hashed-pass');
      const findUnique = jest.fn().mockResolvedValueOnce({
        id: 9,
        username: 'juan',
        password: 'old-hash',
        token_2fa: 'ABC',
        mfa_new_secret: null,
        mfa_reset_expires: null,
      });
      const update = jest.fn().mockResolvedValue({});
      const append = jest.fn().mockResolvedValue(undefined);
      const { svc } = buildService({ findUnique, update, append });

      const result = await svc.changeMyPassword(9, {
        currentPassword: 'Actual123',
        newPassword: 'Nueva123',
        confirmarPassword: 'Nueva123',
      });

      expect(mockBcryptCompare).toHaveBeenCalledWith('Actual123', 'old-hash');
      expect(mockBcryptHash).toHaveBeenCalledWith('Nueva123', 10);
      expect(result).toEqual({
        message: 'Contraseña actualizada correctamente',
      });
      expect(append).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'user_self_password_changed' }),
      );
    });
  });

  describe('initMy2faReconfigure', () => {
    it('valida password, prepara secreto nuevo y devuelve otpauth_url', async () => {
      mockBcryptCompare.mockResolvedValue(true);
      mockGenerateSecret.mockReturnValue({
        base32: 'NEWSECRET',
        otpauth_url: 'otpauth://totp/test',
      });
      const findUnique = jest.fn().mockResolvedValueOnce({
        id: 7,
        username: 'juan',
        password: 'old-hash',
        token_2fa: 'OLD',
        mfa_new_secret: null,
        mfa_reset_expires: null,
      });
      const update = jest.fn().mockResolvedValue({});
      const { svc } = buildService({ findUnique, update });

      const result = await svc.initMy2faReconfigure(7, {
        currentPassword: 'Actual123',
      });

      expect(result).toEqual({ otpauth_url: 'otpauth://totp/test' });
      expect(mockGenerateSecret).toHaveBeenCalled();
    });
  });

  describe('confirmMy2faReconfigure', () => {
    it('confirma el nuevo TOTP y persiste el secreto', async () => {
      mockTotpVerify.mockReturnValue(true);
      const findUnique = jest.fn().mockResolvedValueOnce({
        id: 7,
        username: 'juan',
        password: 'old-hash',
        token_2fa: 'OLD',
        mfa_new_secret: 'NEWSECRET',
        mfa_reset_expires: new Date(Date.now() + 60_000),
      });
      const update = jest.fn().mockResolvedValue({});
      const { svc } = buildService({ findUnique, update });

      const result = await svc.confirmMy2faReconfigure(7, {
        totpCode: '123456',
      });

      expect(mockTotpVerify).toHaveBeenCalledWith(
        expect.objectContaining({
          secret: 'NEWSECRET',
          token: '123456',
        }),
      );
      expect(result).toEqual({
        message: 'Autenticador 2FA configurado correctamente',
      });
    });
  });

  // ─── getPhotoUrl ──────────────────────────────────────────────────────────

  describe('getPhotoUrl', () => {
    it('devuelve la URL cuando existe', async () => {
      const { svc } = buildService({
        queryRaw: jest
          .fn()
          .mockResolvedValue([{ photo_url: 'https://cdn/foto.jpg' }]),
      });
      const result = await svc.getPhotoUrl(1);
      expect(result).toBe('https://cdn/foto.jpg');
    });

    it('devuelve null cuando el usuario no tiene foto', async () => {
      const { svc } = buildService({
        queryRaw: jest.fn().mockResolvedValue([{ photo_url: null }]),
      });
      const result = await svc.getPhotoUrl(1);
      expect(result).toBeNull();
    });

    it('devuelve null cuando no hay filas', async () => {
      const { svc } = buildService({
        queryRaw: jest.fn().mockResolvedValue([]),
      });
      const result = await svc.getPhotoUrl(99);
      expect(result).toBeNull();
    });
  });

  // ─── uploadPhoto ──────────────────────────────────────────────────────────

  describe('uploadPhoto', () => {
    const detected = {
      family: 'image' as const,
      mimeType: 'image/jpeg',
      extension: 'jpg',
    };

    it('sube la foto y retorna la URL', async () => {
      mockValidate.mockResolvedValue(detected);
      const { svc, mockMinio } = buildService({
        uploadFile: jest.fn().mockResolvedValue('https://cdn/profile/uuid.jpg'),
      });

      const result = await svc.uploadPhoto(1, fakeFile());

      expect(result).toBe('https://cdn/profile/uuid.jpg');
      expect(mockMinio.uploadFile).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringMatching(/^profile\/.+\.jpg$/),
        'image/jpeg',
      );
    });

    it('limpia el archivo y propaga el error si validateStoredMediaFile lanza', async () => {
      mockValidate.mockRejectedValue(new BadRequestException('Tipo inválido'));
      const { svc } = buildService();
      const file = fakeFile('/tmp/bad.bin');

      await expect(svc.uploadPhoto(1, file)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockRemove).toHaveBeenCalledWith('/tmp/bad.bin');
    });

    it('limpia el archivo incluso si minio falla', async () => {
      mockValidate.mockResolvedValue(detected);
      const { svc } = buildService({
        uploadFile: jest.fn().mockRejectedValue(new Error('MinIO error')),
      });
      const file = fakeFile('/tmp/img.jpg');

      await expect(svc.uploadPhoto(1, file)).rejects.toThrow('MinIO error');
      expect(mockRemove).toHaveBeenCalledWith('/tmp/img.jpg');
    });

    it('lanza BadRequestException si minio devuelve URL vacía', async () => {
      mockValidate.mockResolvedValue(detected);
      const { svc } = buildService({
        uploadFile: jest.fn().mockResolvedValue(null),
      });

      await expect(svc.uploadPhoto(1, fakeFile())).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ─── removePhoto ──────────────────────────────────────────────────────────

  describe('removePhoto', () => {
    it('ejecuta UPDATE para poner photo_url a NULL', async () => {
      const executeRaw = jest.fn().mockResolvedValue(1);
      const { svc } = buildService({ executeRaw });

      await svc.removePhoto(5);

      expect(executeRaw).toHaveBeenCalledTimes(1);
    });
  });
});
