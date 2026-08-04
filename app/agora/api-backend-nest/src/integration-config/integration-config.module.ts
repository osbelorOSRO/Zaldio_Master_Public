import { Module } from '@nestjs/common';
import { PrismaService } from '../database/prisma/prisma.service';
import { CacheConfigModule } from '../cache/cache.module';
import { AuthModule } from '../auth/auth.module';
import { RequirePermissionGuard } from '../accesos/guards';
import { IntegrationConfigService } from './integration-config.service';
import { IntegrationConfigRepository } from './repositories/integration-config.repository';
import { IntegrationConfigController } from './integration-config.controller';

@Module({
  imports: [AuthModule, CacheConfigModule],
  controllers: [IntegrationConfigController],
  providers: [
    PrismaService,
    RequirePermissionGuard,
    IntegrationConfigRepository,
    IntegrationConfigService,
  ],
  exports: [IntegrationConfigService],
})
export class IntegrationConfigModule {}
