import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { CacheConfigModule } from '../cache/cache.module';
import { RequirePermissionGuard } from '../accesos/guards';
import { SalesRecordController } from './sales-record.controller';
import { SalesCatalogService } from './sales-catalog.service';
import { SalesPriceLevelService } from './sales-price-level.service';
import { SalesService } from './sales.service';
import { SalesCatalogRepository } from './repositories/sales-catalog.repository';
import { SalesPriceLevelRepository } from './repositories/sales-price-level.repository';
import { SalesRepository } from './repositories/sales.repository';

@Module({
  imports: [AuthModule, CacheConfigModule],
  controllers: [SalesRecordController],
  providers: [
    SalesCatalogRepository,
    SalesCatalogService,
    SalesPriceLevelRepository,
    SalesPriceLevelService,
    SalesRepository,
    SalesService,
    PrismaService,
    RequirePermissionGuard,
  ],
})
export class SalesRecordModule {}
