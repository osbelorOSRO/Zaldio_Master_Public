import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CacheConfigModule } from '../cache/cache.module';
import { RequirePermissionGuard } from '../accesos/guards';
import { MetaConfigController } from './meta-config.controller';
import { MetaConfigService } from './meta-config.service';
import { MetaConfigRepository } from './repositories/meta-config.repository';

@Module({
  imports: [AuthModule, CacheConfigModule],
  controllers: [MetaConfigController],
  providers: [MetaConfigRepository, MetaConfigService, RequirePermissionGuard],
  exports: [MetaConfigService],
})
export class MetaConfigModule {}
