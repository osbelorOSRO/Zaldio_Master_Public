import { Injectable } from '@nestjs/common';
import type { offer, offer_modality } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateCatalogDto } from '../dto/create-catalog.dto';
import { UpdateCatalogDto } from '../dto/update-catalog.dto';

@Injectable()
export class SalesCatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<offer[]> {
    return this.prisma.offer.findMany({
      orderBy: [{ code: 'asc' }, { modality: 'asc' }],
    });
  }

  findByCodeAndModality(
    code: string,
    modality: offer_modality,
  ): Promise<offer | null> {
    return this.prisma.offer.findUnique({
      where: { code_modality: { code, modality } },
    });
  }

  findById(id: number): Promise<offer | null> {
    return this.prisma.offer.findUnique({ where: { id } });
  }

  create(dto: CreateCatalogDto): Promise<offer> {
    return this.prisma.offer.create({ data: dto });
  }

  update(id: number, dto: UpdateCatalogDto): Promise<offer> {
    return this.prisma.offer.update({ where: { id }, data: dto });
  }

  deleteSoftDeletedSalesForOffer(id: number): Promise<{ count: number }> {
    return this.prisma.sale_record.deleteMany({
      where: { offer_id: id, deleted_at: { not: null } },
    });
  }

  delete(id: number): Promise<offer> {
    return this.prisma.offer.delete({ where: { id } });
  }
}
