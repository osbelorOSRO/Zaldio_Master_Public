import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { InternalMasterUsersController } from './internal-master-users.controller';
import { UsersService } from './users.service';
import { UsersRepository } from './repositories/users.repository';
import { AuthModule } from '../../auth/auth.module';
import { AuditModule } from '../../audit/audit.module';

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [UsersController, InternalMasterUsersController],
  providers: [UsersRepository, UsersService],
})
export class UsersModule {}
