import { Module } from '@nestjs/common';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { SessionsRepository } from './repositories/sessions.repository';
import { AuthModule } from '../../auth/auth.module';
import { RequirePermissionGuard } from '../guards';

@Module({
  imports: [AuthModule],
  controllers: [SessionsController],
  providers: [SessionsRepository, SessionsService, RequirePermissionGuard],
  exports: [SessionsService],
})
export class SessionsModule {}
