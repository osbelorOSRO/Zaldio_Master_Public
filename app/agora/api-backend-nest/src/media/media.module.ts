import { Module } from '@nestjs/common';
import { MediaController } from './media.controller';
import { StickersController } from './stickers.controller';
import { MediaService } from './media.service';
import { MediaGalleryRepository } from './repositories/media-gallery.repository';
import { MinioModule } from '../minio/minio.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { RequirePermissionGuard } from '../accesos/guards';
import { N8nAuthGuard, BaileysInternalTokenGuard } from '../shared/guards';

@Module({
  imports: [MinioModule, AuthModule],
  controllers: [MediaController, StickersController],
  providers: [
    MediaGalleryRepository,
    MediaService,
    PrismaService,
    RequirePermissionGuard,
    N8nAuthGuard,
    BaileysInternalTokenGuard,
  ],
})
export class MediaModule {}
