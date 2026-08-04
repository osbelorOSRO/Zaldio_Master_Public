import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { MinioModule } from '../minio/minio.module';
import { SessionsModule } from '../accesos/sessions/sessions.module';
import { UserProfileController } from './user-profile.controller';
import { UserProfileService } from './user-profile.service';
import { UserProfileRepository } from './repositories/user-profile.repository';

@Module({
  imports: [AuthModule, MinioModule, SessionsModule, AuditModule],
  controllers: [UserProfileController],
  providers: [UserProfileRepository, UserProfileService, PrismaService],
})
export class UserProfileModule {}
