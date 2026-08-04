import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OffersRepository, OfferRow } from './repositories/offers.repository';
import { CreateOfferDto } from './dto/create-offer.dto';
import { UpdateOfferDto } from './dto/update-offer.dto';

export type { OfferRow } from './repositories/offers.repository';

@Injectable()
export class OffersService {
  constructor(private readonly repo: OffersRepository) {}

  findAll(): Promise<OfferRow[]> {
    return this.repo.findAll();
  }

  async findOne(codigo: string): Promise<OfferRow> {
    const rows = await this.repo.findByCodigo(codigo);
    if (!rows[0])
      throw new NotFoundException(`Oferta "${codigo}" no encontrada`);
    return rows[0];
  }

  async create(dto: CreateOfferDto): Promise<OfferRow> {
    const existing = await this.repo.findCodigoExists(dto.codigo);
    if (existing[0])
      throw new ConflictException(`El código "${dto.codigo}" ya existe`);

    return this.repo.insert(dto);
  }

  async update(codigo: string, dto: UpdateOfferDto): Promise<OfferRow> {
    await this.findOne(codigo);

    const updated = await this.repo.updateFields(codigo, dto);
    return updated ?? this.findOne(codigo);
  }

  async remove(codigo: string): Promise<{ ok: boolean; codigo: string }> {
    await this.findOne(codigo);
    await this.repo.delete(codigo);
    return { ok: true, codigo };
  }
}
