import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MetaConfigModule } from '../meta-config/meta-config.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { RequirePermissionGuard } from '../accesos/guards';
import { N8nAuthGuard } from '../shared/guards';
import { SocialPostingsController } from './social-postings.controller';
import { SocialPostingsN8nController } from './social-postings-n8n.controller';
import { SocialPostingsService } from './social-postings.service';
import { SocialPostingsRepository } from './repositories/social-postings.repository';

@Module({
  imports: [AuthModule, MetaConfigModule],
  controllers: [SocialPostingsController, SocialPostingsN8nController],
  providers: [
    SocialPostingsRepository,
    SocialPostingsService,
    PrismaService,
    RequirePermissionGuard,
    N8nAuthGuard,
  ],
})
export class SocialPostingsModule {}
