import { Injectable } from '@nestjs/common';
import type { price_level } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreatePriceLevelDto } from '../dto/create-price-level.dto';
import { UpdatePriceLevelDto } from '../dto/update-price-level.dto';

@Injectable()
export class SalesPriceLevelRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<price_level[]> {
    return this.prisma.price_level.findMany({
      orderBy: [{ level: 'asc' }, { range: 'asc' }],
    });
  }

  findByLevelAndRange(
    level: number,
    range: number,
  ): Promise<price_level | null> {
    return this.prisma.price_level.findUnique({
      where: { level_range: { level, range } },
    });
  }

  findById(id: number): Promise<price_level | null> {
    return this.prisma.price_level.findUnique({ where: { id } });
  }

  create(dto: CreatePriceLevelDto): Promise<price_level> {
    return this.prisma.price_level.create({ data: dto });
  }

  update(id: number, dto: UpdatePriceLevelDto): Promise<price_level> {
    return this.prisma.price_level.update({ where: { id }, data: dto });
  }

  delete(id: number): Promise<price_level> {
    return this.prisma.price_level.delete({ where: { id } });
  }
}
