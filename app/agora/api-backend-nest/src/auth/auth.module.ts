import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { VaultService } from './vault.service';
import { PanelJwtAuthGuard } from './panel-jwt-auth.guard';
import { SuperadminJwtGuard } from './superadmin-jwt.guard';
import { VAULT_GATEWAY } from './interfaces/vault-gateway.interface';
import { CacheConfigModule } from '../cache/cache.module';
import { JtiDenylistService } from './jti-denylist.service';

@Module({
  imports: [CacheConfigModule],
  controllers: [],
  providers: [
    AuthService,
    VaultService,
    JtiDenylistService,
    { provide: VAULT_GATEWAY, useExisting: VaultService },
    PanelJwtAuthGuard,
    SuperadminJwtGuard,
  ],
  exports: [
    AuthService,
    VaultService,
    JtiDenylistService,
    VAULT_GATEWAY,
    PanelJwtAuthGuard,
    SuperadminJwtGuard,
  ],
})
export class AuthModule {}
