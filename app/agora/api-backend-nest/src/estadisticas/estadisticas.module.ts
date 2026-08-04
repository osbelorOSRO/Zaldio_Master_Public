import { Module } from '@nestjs/common';
import { EstadisticasService } from './estadisticas.service';
import { EstadisticasRepository } from './repositories/estadisticas.repository';
import { EstadisticasController } from './estadisticas.controller';
import { PrismaService } from '../database/prisma/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { RequirePermissionGuard } from '../accesos/guards';

@Module({
  imports: [AuthModule],
  controllers: [EstadisticasController],
  providers: [
    EstadisticasRepository,
    EstadisticasService,
    PrismaService,
    RequirePermissionGuard,
  ],
})
export class EstadisticasModule {}
