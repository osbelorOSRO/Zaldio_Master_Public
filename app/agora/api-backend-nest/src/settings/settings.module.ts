import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { SettingsRepository } from './repositories/settings.repository';
import { PrismaService } from '../database/prisma/prisma.service';
import { RequirePermissionGuard } from '../accesos/guards';
import { AuthModule } from '../auth/auth.module';
import { CacheConfigModule } from '../cache/cache.module';

@Module({
  imports: [AuthModule, CacheConfigModule],
  controllers: [SettingsController],
  providers: [
    SettingsRepository,
    SettingsService,
    PrismaService,
    RequirePermissionGuard,
  ],
})
export class SettingsModule {}
