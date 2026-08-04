import { Global, Module } from '@nestjs/common';
import { CacheConfigModule } from '../cache/cache.module';
import { MasterPrismaService } from './master-prisma.service';
import { MasterVaultService } from './master-vault.service';
import { MasterCacheService } from './master-cache.service';
import { MasterJtiDenylistService } from './master-jti-denylist.service';
import { MasterAuthService } from './master-auth.service';
import { MasterAuthAuditLogService } from './master-auth-audit-log.service';
import { MasterAuthAuditLogRepository } from './repositories/master-auth-audit-log.repository';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { MasterSuperadminJwtGuard } from './master-superadmin-jwt.guard';
import { MasterAccessAuthService } from './master-access-auth.service';
import { MasterAccessAuthRepository } from './repositories/master-access-auth.repository';
import { MasterAccessAuthController } from './master-access-auth.controller';

/**
 * Módulo de identidad/auth de master: 100% propio, sin importar nada de
 * src/accesos/* ni src/auth/* salvo utilidades puras sin estado. BD, cache,
 * Vault y firma de JWT son todos instancias dedicadas a master.
 */
@Global()
@Module({
  imports: [CacheConfigModule],
  controllers: [MasterAccessAuthController],
  providers: [
    MasterPrismaService,
    MasterVaultService,
    MasterCacheService,
    MasterJtiDenylistService,
    MasterAuthService,
    MasterAuthAuditLogRepository,
    MasterAuthAuditLogService,
    MasterPanelJwtAuthGuard,
    MasterSuperadminJwtGuard,
    MasterAccessAuthRepository,
    MasterAccessAuthService,
  ],
  exports: [
    MasterPrismaService,
    MasterVaultService,
    MasterCacheService,
    MasterJtiDenylistService,
    MasterAuthService,
    MasterAuthAuditLogService,
    MasterPanelJwtAuthGuard,
    MasterSuperadminJwtGuard,
  ],
})
export class MasterAuthModule {}
