import { Module } from '@nestjs/common';
import { AccessAuthController } from './access-auth.controller';
import { AccessAuthService } from './access-auth.service';
import { AccessAuthRepository } from './repositories/access-auth.repository';
import { AuthModule } from '../../auth/auth.module';
import { AuditModule } from '../../audit/audit.module';

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [AccessAuthController],
  providers: [AccessAuthRepository, AccessAuthService],
})
export class AccessAuthModule {}
