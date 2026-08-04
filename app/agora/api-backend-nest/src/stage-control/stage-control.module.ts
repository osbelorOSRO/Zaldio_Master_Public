import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { RequirePermissionGuard } from '../accesos/guards';
import { MetaInboxThreadModule } from '../meta-inbox/meta-inbox-thread.module';
import { StageControlController } from './stage-control.controller';
import { StageControlService } from './stage-control.service';
import { StageControlRepository } from './repositories/stage-control.repository';

@Module({
  imports: [AuthModule, MetaInboxThreadModule],
  controllers: [StageControlController],
  providers: [
    StageControlRepository,
    StageControlService,
    PrismaService,
    RequirePermissionGuard,
  ],
})
export class StageControlModule {}
