import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { MasterMinioService } from './master-minio.service';
import {
  validateStoredMediaFile,
  removeFileQuietly,
} from '../media/media-security';
import { MasterUserProfileRepository } from './repositories/master-user-profile.repository';

/** Fork de UserProfileService para master: BD y storage propios. */
@Injectable()
export class MasterUserProfileService {
  constructor(
    private readonly repo: MasterUserProfileRepository,
    private readonly minio: MasterMinioService,
  ) {}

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
