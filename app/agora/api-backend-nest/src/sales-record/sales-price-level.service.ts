import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { price_level } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { SalesPriceLevelRepository } from './repositories/sales-price-level.repository';
import { CreatePriceLevelDto } from './dto/create-price-level.dto';
import { UpdatePriceLevelDto } from './dto/update-price-level.dto';

const CACHE_KEY = 'sales:price-matrix:list';
const CACHE_TTL = 300;

@Injectable()
export class SalesPriceLevelService {
  constructor(
    private readonly repo: SalesPriceLevelRepository,
    private readonly cache: CacheService,
  ) {}

  async listPriceMatrix(): Promise<price_level[]> {
    const cached = await this.cache.get<price_level[]>(CACHE_KEY);
    if (cached) return cached;
    const result = await this.repo.findAll();
    await this.cache.set(CACHE_KEY, result, CACHE_TTL);
    return result;
  }

  async createPriceLevel(dto: CreatePriceLevelDto): Promise<price_level> {
    const exists = await this.repo.findByLevelAndRange(dto.level, dto.range);
    if (exists)
      throw new ConflictException(
        `Ya existe precio para level ${dto.level} / rango ${dto.range}`,
      );
    const result = await this.repo.create(dto);
    await this.cache.del(CACHE_KEY);
    return result;
  }

  async updatePriceLevel(
    id: number,
    dto: UpdatePriceLevelDto,
  ): Promise<price_level> {
    const entry = await this.repo.findById(id);
    if (!entry)
      throw new NotFoundException(`Entrada de precio #${id} no encontrada`);
    const result = await this.repo.update(id, dto);
    await this.cache.del(CACHE_KEY);
    return result;
  }

  async deletePriceLevel(id: number): Promise<{ ok: boolean; id: number }> {
    const entry = await this.repo.findById(id);
    if (!entry)
      throw new NotFoundException(`Entrada de precio #${id} no encontrada`);
    await this.repo.delete(id);
    await this.cache.del(CACHE_KEY);
    return { ok: true, id };
  }
}
