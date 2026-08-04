import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { offer } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { SalesCatalogRepository } from './repositories/sales-catalog.repository';
import { CreateCatalogDto } from './dto/create-catalog.dto';
import { UpdateCatalogDto } from './dto/update-catalog.dto';

const CACHE_KEY = 'sales:catalog:list';
const CACHE_TTL = 300;

@Injectable()
export class SalesCatalogService {
  constructor(
    private readonly repo: SalesCatalogRepository,
    private readonly cache: CacheService,
  ) {}

  async listCatalog(): Promise<offer[]> {
    const cached = await this.cache.get<offer[]>(CACHE_KEY);
    if (cached) return cached;
    const result = await this.repo.findAll();
    await this.cache.set(CACHE_KEY, result, CACHE_TTL);
    return result;
  }

  async createCatalog(dto: CreateCatalogDto): Promise<offer> {
    const exists = await this.repo.findByCodeAndModality(
      dto.code,
      dto.modality,
    );
    if (exists)
      throw new ConflictException(
        `Ya existe oferta "${dto.code}" / ${dto.modality}`,
      );
    const result = await this.repo.create(dto);
    await this.cache.del(CACHE_KEY);
    return result;
  }

  async updateCatalog(id: number, dto: UpdateCatalogDto): Promise<offer> {
    await this.findOfferOrThrow(id);
    const result = await this.repo.update(id, dto);
    await this.cache.del(CACHE_KEY);
    return result;
  }

  async deleteCatalog(id: number): Promise<{ ok: boolean; id: number }> {
    await this.findOfferOrThrow(id);
    // Purgar ventas ya soft-deleted antes del borrado; ventas activas siguen bloqueando (FK → 409)
    await this.repo.deleteSoftDeletedSalesForOffer(id);
    try {
      await this.repo.delete(id);
    } catch {
      throw new ConflictException(
        'No se puede eliminar: la oferta tiene ventas activas asociadas',
      );
    }
    await this.cache.del(CACHE_KEY);
    return { ok: true, id };
  }

  private async findOfferOrThrow(id: number): Promise<offer> {
    const offer = await this.repo.findById(id);
    if (!offer) throw new NotFoundException(`Oferta #${id} no encontrada`);
    return offer;
  }
}
