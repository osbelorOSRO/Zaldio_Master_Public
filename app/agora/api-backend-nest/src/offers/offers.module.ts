import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { RequirePermissionGuard } from '../accesos/guards';
import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';
import { OffersRepository } from './repositories/offers.repository';

@Module({
  imports: [AuthModule],
  controllers: [OffersController],
  providers: [
    OffersRepository,
    OffersService,
    PrismaService,
    RequirePermissionGuard,
  ],
})
export class OffersModule {}
