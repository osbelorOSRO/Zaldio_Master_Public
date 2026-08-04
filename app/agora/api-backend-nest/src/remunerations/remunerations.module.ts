import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RequirePermissionGuard } from '../accesos/guards';
import { PrismaService } from '../database/prisma/prisma.service';
import { RemunerationsController } from './remunerations.controller';
import { RemunerationsService } from './remunerations.service';
import { RemunerationsRepository } from './repositories/remunerations.repository';

@Module({
  imports: [AuthModule],
  controllers: [RemunerationsController],
  providers: [
    RemunerationsRepository,
    RemunerationsService,
    PrismaService,
    RequirePermissionGuard,
  ],
})
export class RemunerationsModule {}
