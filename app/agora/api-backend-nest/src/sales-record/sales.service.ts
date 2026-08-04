import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { points_level } from '@prisma/client';
import {
  SalesRepository,
  SaleWithOffer,
  WonLeadOption,
} from './repositories/sales.repository';
import { CreateSaleDto } from './dto/create-sale.dto';
import { UpdateSaleDto } from './dto/update-sale.dto';
import { computeRange } from './utils/range';
import { monthUtcRange, parseDateOnlyToUtcDate } from '../shared/date-only';

export type {
  SaleWithOffer,
  WonLeadOption,
} from './repositories/sales.repository';

@Injectable()
export class SalesService {
  constructor(private readonly repo: SalesRepository) {}

  listMonthlyPoints(): Promise<points_level[]> {
    return this.repo.listMonthlyPoints();
  }

  async getMonthlyPoints(
    year: number,
    month: number,
  ): Promise<{
    year: number;
    month: number;
    total_points: number;
    active_range: number;
  }> {
    const entry = await this.repo.findMonthlyPoints(year, month);
    const totalPoints = entry ? Number(entry.total_points) : 0;
    return {
      year,
      month,
      total_points: totalPoints,
      active_range: computeRange(totalPoints),
    };
  }

  listSales(year?: number, month?: number): Promise<SaleWithOffer[]> {
    const now = new Date();
    const y = year ?? now.getUTCFullYear();
    const m = month ?? now.getUTCMonth() + 1;
    const { start, end } = monthUtcRange(y, m);
    return this.repo.listSales(start, end);
  }

  searchWonLeads(q?: string): Promise<WonLeadOption[]> {
    const term = (q ?? '').trim();
    if (term.length < 2) return Promise.resolve([]);
    return this.repo.searchWonLeads(term);
  }

  async closeLead(sessionId: string): Promise<void> {
    const lead = await this.repo.findLeadResultAndClosed(sessionId);
    if (!lead) {
      throw new NotFoundException(
        `Lead con session_id "${sessionId}" no encontrado`,
      );
    }
    if (lead.result !== 'GANADO') {
      throw new ConflictException(
        'Solo se pueden cerrar leads marcados como GANADO',
      );
    }
    if (lead.sales_closed) {
      throw new ConflictException('Este lead ya fue cerrado');
    }
    await this.repo.markLeadClosed(sessionId);
  }

  createSale(
    dto: CreateSaleDto,
    actorUserId?: number | null,
  ): Promise<SaleWithOffer> {
    return this.repo.runInTransaction(async (tx) => {
      const offer = await this.repo.findOfferByCodeModality(
        tx,
        dto.offers_code,
        dto.modality,
      );
      if (!offer) {
        throw new NotFoundException(
          `Oferta "${dto.offers_code}" / ${dto.modality} no encontrada en el catálogo`,
        );
      }

      if (dto.session_id) {
        const lead = await this.repo.findLeadResultRaw(tx, dto.session_id);
        if (!lead[0]) {
          throw new NotFoundException(
            `Lead con session_id "${dto.session_id}" no encontrado`,
          );
        }
        if (lead[0].result !== 'GANADO') {
          throw new ConflictException(
            'El lead seleccionado no está marcado como GANADO',
          );
        }
      }

      const sellerUserId = dto.seller_user_id ?? actorUserId ?? null;
      if (dto.seller_user_id != null) {
        await this.assertSellerExists(dto.seller_user_id, tx);
      }

      const fecha = parseDateOnlyToUtcDate(dto.fecha);
      const year = fecha.getUTCFullYear();
      const month = fecha.getUTCMonth() + 1;

      const monthly = await this.repo.findMonthlyPoints(year, month, tx);
      const oldTotal = monthly ? Number(monthly.total_points) : 0;
      const oldRange = computeRange(oldTotal);
      const newTotal = oldTotal + Number(offer.points);
      const newRange = computeRange(newTotal);

      await this.repo.upsertMonthlyPoints(tx, year, month, newTotal);

      if (newRange !== oldRange) {
        await this.recalculateMonth(tx, year, month, newRange);
      }

      const priceEntry = await this.repo.findPriceEntry(
        tx,
        offer.level,
        newRange,
      );
      if (!priceEntry) {
        throw new NotFoundException(
          `No hay precio configurado para level ${offer.level} / rango ${newRange}. Configure la matriz de precios primero.`,
        );
      }

      return this.repo.createSaleRecord(tx, {
        fecha,
        run: dto.run,
        full_name: dto.full_name,
        phone: dto.phone,
        address: dto.address,
        city: dto.city,
        province: dto.province,
        country: dto.country,
        contract_number: dto.contract_number,
        modality: dto.modality,
        offers_code: dto.offers_code,
        session_id: dto.session_id ?? null,
        offer_id: offer.id,
        level_price: offer.level,
        points: offer.points,
        offers_price: priceEntry.price,
        seller_user_id: sellerUserId,
      });
    });
  }

  async bulkImportSales(
    dtos: CreateSaleDto[],
    actorUserId?: number | null,
  ): Promise<{
    total: number;
    inserted: number;
    errors: Array<{ index: number; error: string }>;
  }> {
    const errors: Array<{ index: number; error: string }> = [];
    let inserted = 0;

    for (let i = 0; i < dtos.length; i++) {
      try {
        await this.createSale(dtos[i], actorUserId);
        inserted++;
      } catch (err) {
        errors.push({
          index: i,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { total: dtos.length, inserted, errors };
  }

  async updateSale(id: number, dto: UpdateSaleDto): Promise<SaleWithOffer> {
    const record = await this.repo.findSaleById(id);
    if (!record || record.deleted_at)
      throw new NotFoundException(`Venta #${id} no encontrada`);
    if (dto.seller_user_id !== undefined && dto.seller_user_id !== null) {
      await this.assertSellerExists(dto.seller_user_id);
    }
    return this.repo.updateSaleRecord(id, dto);
  }

  private async assertSellerExists(
    sellerUserId: number,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const seller = await this.repo.findSeller(sellerUserId, tx);
    if (!seller) {
      throw new NotFoundException(`Vendedor #${sellerUserId} no encontrado`);
    }
  }

  deleteSale(id: number): Promise<{ ok: boolean; id: number }> {
    return this.repo.runInTransaction(async (tx) => {
      const record = await this.repo.findSaleById(id, tx);
      if (!record || record.deleted_at)
        throw new NotFoundException(`Venta #${id} no encontrada`);

      await this.repo.softDeleteSaleRecord(tx, id);

      const fecha = new Date(record.fecha);
      const year = fecha.getUTCFullYear();
      const month = fecha.getUTCMonth() + 1;

      const monthly = await this.repo.findMonthlyPoints(year, month, tx);
      if (monthly) {
        const oldTotal = Number(monthly.total_points);
        const oldRange = computeRange(oldTotal);
        const newTotal = Math.max(0, oldTotal - Number(record.points));
        const newRange = computeRange(newTotal);

        await this.repo.updateMonthlyPoints(tx, year, month, newTotal);

        if (newRange !== oldRange) {
          await this.recalculateMonth(tx, year, month, newRange);
        }
      }

      return { ok: true, id };
    });
  }

  private async recalculateMonth(
    tx: Prisma.TransactionClient,
    year: number,
    month: number,
    newRange: number,
  ): Promise<void> {
    const { start, end } = monthUtcRange(year, month);

    const distinctLevels = await this.repo.findDistinctLevelsForMonth(
      tx,
      start,
      end,
    );
    const levels = distinctLevels.map((d) => d.level_price);
    if (levels.length === 0) return;

    // Una sola consulta para todos los precios del nuevo rango (evita el N+1:
    // antes era un findUnique por cada nivel distinto).
    const priceEntries = await this.repo.findPriceEntriesForRange(
      tx,
      newRange,
      levels,
    );
    const priceByLevel = new Map(priceEntries.map((p) => [p.level, p.price]));

    for (const level of levels) {
      const price = priceByLevel.get(level);
      if (price === undefined) continue;
      await this.repo.bulkUpdateSalesPrice(tx, level, start, end, price);
    }
  }
}
