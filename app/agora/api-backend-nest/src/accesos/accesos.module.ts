import { Module, OnModuleInit } from '@nestjs/common';
import { AccessAuthModule } from './access-auth/access-auth.module';
import { AuthModule } from '../auth/auth.module';
import { SessionsModule } from './sessions/sessions.module';
import { SessionsService } from './sessions/sessions.service';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { PermissionsModule } from './permissions/permissions.module';
import { ReportsModule } from './reports/reports.module';
import { TenantAuthBootstrapService } from './tenant-auth-bootstrap.service';
import { TenantAuthBootstrapRepository } from './repositories/tenant-auth-bootstrap.repository';

@Module({
  imports: [
    AccessAuthModule,
    AuthModule,
    SessionsModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
    ReportsModule,
  ],
  providers: [TenantAuthBootstrapRepository, TenantAuthBootstrapService],
})
export class AccessModule implements OnModuleInit {
  constructor(private readonly sessionsService: SessionsService) {}

  onModuleInit() {
    setInterval(
      () => this.sessionsService.limpiarSesionesExpiradas(),
      60 * 60 * 1000,
    );
  }
}
