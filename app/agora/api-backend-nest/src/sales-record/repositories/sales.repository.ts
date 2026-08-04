import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { points_level, offer_modality } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { UpdateSaleDto } from '../dto/update-sale.dto';

export const saleInclude = {
  offer: true,
  seller: {
    select: {
      id: true,
      username: true,
      nombre: true,
      apellido: true,
      run: true,
    },
  },
} satisfies Prisma.sale_recordInclude;

export type SaleWithOffer = Prisma.sale_recordGetPayload<{
  include: typeof saleInclude;
}>;

export type WonLeadOption = {
  sessionId: string;
  displayName: string;
  rut: string | null;
  phone: string | null;
  createdAt: Date;
  hasSales: boolean;
  isClosed: boolean;
};

type Client = PrismaService | Prisma.TransactionClient;

@Injectable()
export class SalesRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  listMonthlyPoints(): Promise<points_level[]> {
    return this.prisma.points_level.findMany({
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });
  }

  findMonthlyPoints(
    year: number,
    month: number,
    client: Client = this.prisma,
  ): Promise<points_level | null> {
    return client.points_level.findUnique({
      where: { year_month: { year, month } },
    });
  }

  listSales(start: Date, end: Date): Promise<SaleWithOffer[]> {
    return this.prisma.sale_record.findMany({
      where: {
        deleted_at: null,
        fecha: { gte: start, lt: end },
      },
      orderBy: { fecha: 'desc' },
      include: saleInclude,
    });
  }

  searchWonLeads(term: string): Promise<WonLeadOption[]> {
    return this.prisma.$queryRawUnsafe<WonLeadOption[]>(
      `
      SELECT
        lsa.session_id AS "sessionId",
        c.display_name AS "displayName",
        c.rut,
        c.phone,
        lsa.created_at AS "createdAt",
        EXISTS (
          SELECT 1 FROM sales_record sr
          WHERE sr.session_id = lsa.session_id AND sr.deleted_at IS NULL
        ) AS "hasSales",
        lsa.sales_closed AS "isClosed"
      FROM lead_sales_analysis lsa
      JOIN threads t ON t.session_id = lsa.session_id
      JOIN meta_inbox_contacts c ON c.actor_external_id = t.actor_external_id
      WHERE lsa.result = 'GANADO'
        AND (c.rut ILIKE $1 OR c.display_name ILIKE $1 OR c.phone ILIKE $1)
      ORDER BY lsa.created_at DESC
      LIMIT 20
      `,
      `%${term}%`,
    );
  }

  findLeadResultAndClosed(
    sessionId: string,
  ): Promise<{ result: string; sales_closed: boolean } | null> {
    return this.prisma.lead_sales_analysis.findUnique({
      where: { session_id: sessionId },
      select: { result: true, sales_closed: true },
    });
  }

  markLeadClosed(sessionId: string) {
    return this.prisma.lead_sales_analysis.update({
      where: { session_id: sessionId },
      data: { sales_closed: true },
    });
  }

  findOfferByCodeModality(
    tx: Prisma.TransactionClient,
    code: string,
    modality: offer_modality,
  ) {
    return tx.offer.findUnique({
      where: { code_modality: { code, modality } },
    });
  }

  findLeadResultRaw(
    tx: Prisma.TransactionClient,
    sessionId: string,
  ): Promise<{ result: string }[]> {
    return tx.$queryRawUnsafe<{ result: string }[]>(
      `SELECT result FROM lead_sales_analysis WHERE session_id = $1`,
      sessionId,
    );
  }

  findSeller(sellerUserId: number, client: Client = this.prisma) {
    return client.usuarios.findFirst({
      where: { id: sellerUserId, cancelado: false },
      select: { id: true },
    });
  }

  upsertMonthlyPoints(
    tx: Prisma.TransactionClient,
    year: number,
    month: number,
    totalPoints: number,
  ) {
    return tx.points_level.upsert({
      where: { year_month: { year, month } },
      create: { year, month, total_points: totalPoints },
      update: { total_points: totalPoints },
    });
  }

  updateMonthlyPoints(
    tx: Prisma.TransactionClient,
    year: number,
    month: number,
    totalPoints: number,
  ) {
    return tx.points_level.update({
      where: { year_month: { year, month } },
      data: { total_points: totalPoints },
    });
  }

  findPriceEntry(tx: Prisma.TransactionClient, level: number, range: number) {
    return tx.price_level.findUnique({
      where: { level_range: { level, range } },
    });
  }

  createSaleRecord(
    tx: Prisma.TransactionClient,
    data: Prisma.sale_recordUncheckedCreateInput,
  ): Promise<SaleWithOffer> {
    return tx.sale_record.create({ data, include: saleInclude });
  }

  findSaleById(id: number, client: Client = this.prisma) {
    return client.sale_record.findUnique({ where: { id } });
  }

  updateSaleRecord(id: number, dto: UpdateSaleDto): Promise<SaleWithOffer> {
    return this.prisma.sale_record.update({
      where: { id },
      data: dto,
      include: saleInclude,
    });
  }

  softDeleteSaleRecord(tx: Prisma.TransactionClient, id: number) {
    return tx.sale_record.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
  }

  findDistinctLevelsForMonth(
    tx: Prisma.TransactionClient,
    start: Date,
    end: Date,
  ) {
    return tx.sale_record.findMany({
      where: { deleted_at: null, fecha: { gte: start, lt: end } },
      select: { level_price: true },
      distinct: ['level_price'],
    });
  }

  findPriceEntriesForRange(
    tx: Prisma.TransactionClient,
    range: number,
    levels: number[],
  ) {
    return tx.price_level.findMany({ where: { range, level: { in: levels } } });
  }

  bulkUpdateSalesPrice(
    tx: Prisma.TransactionClient,
    level: number,
    start: Date,
    end: Date,
    price: number,
  ) {
    return tx.sale_record.updateMany({
      where: {
        deleted_at: null,
        level_price: level,
        fecha: { gte: start, lt: end },
      },
      data: { offers_price: price },
    });
  }
}
