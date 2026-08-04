import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CacheConfigModule } from '../cache/cache.module';
import { RequirePermissionGuard } from '../accesos/guards';
import { FcaConfigController } from './fca-config.controller';
import { FcaConfigService } from './fca-config.service';
import { FcaConfigRepository } from './repositories/fca-config.repository';

@Module({
  imports: [AuthModule, CacheConfigModule],
  controllers: [FcaConfigController],
  providers: [FcaConfigRepository, FcaConfigService, RequirePermissionGuard],
  exports: [FcaConfigService],
})
export class FcaConfigModule {}
