import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { RequirePermissionGuard } from '../accesos/guards';
import { StageTemplatesController } from './stage-templates.controller';
import { StageTemplatesService } from './stage-templates.service';
import { StageTemplatesRepository } from './repositories/stage-templates.repository';

@Module({
  imports: [AuthModule],
  controllers: [StageTemplatesController],
  providers: [
    StageTemplatesRepository,
    StageTemplatesService,
    PrismaService,
    RequirePermissionGuard,
  ],
})
export class StageTemplatesModule {}
