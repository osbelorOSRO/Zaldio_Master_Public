import { SalesRepository, saleInclude } from './sales.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $transaction: jest.fn(),
    $queryRawUnsafe: jest.fn(),
    points_level: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    sale_record: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    lead_sales_analysis: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    usuarios: {
      findFirst: jest.fn(),
    },
    offer: {
      findUnique: jest.fn(),
    },
    price_level: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new SalesRepository(prisma),
    prisma: prisma as any,
  };
}

describe('SalesRepository', () => {
  it('searchWonLeads usa ILIKE parametrizado con %term%', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.searchWonLeads('juan');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`WHERE lsa.result = 'GANADO'`),
      '%juan%',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`LIMIT 20`),
      '%juan%',
    );
  });

  it('listSales filtra deleted_at null y rango de fechas, incluyendo saleInclude', async () => {
    const { repo, prisma } = makeRepo();
    prisma.sale_record.findMany.mockResolvedValue([]);
    const start = new Date('2026-05-01T00:00:00.000Z');
    const end = new Date('2026-06-01T00:00:00.000Z');

    await repo.listSales(start, end);

    expect(prisma.sale_record.findMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        fecha: { gte: start, lt: end },
      },
      orderBy: { fecha: 'desc' },
      include: saleInclude,
    });
  });

  it('upsertMonthlyPoints usa la clave compuesta year_month', async () => {
    const { repo, prisma } = makeRepo();
    const tx = prisma;

    await repo.upsertMonthlyPoints(tx as any, 2026, 5, 17.5);

    expect(prisma.points_level.upsert).toHaveBeenCalledWith({
      where: { year_month: { year: 2026, month: 5 } },
      create: { year: 2026, month: 5, total_points: 17.5 },
      update: { total_points: 17.5 },
    });
  });

  it('bulkUpdateSalesPrice actualiza solo ventas no borradas del nivel y rango temporal', async () => {
    const { repo, prisma } = makeRepo();
    const tx = prisma;
    const start = new Date('2026-05-01T00:00:00.000Z');
    const end = new Date('2026-06-01T00:00:00.000Z');

    await repo.bulkUpdateSalesPrice(tx as any, 5, start, end, 9999);

    expect(prisma.sale_record.updateMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        level_price: 5,
        fecha: { gte: start, lt: end },
      },
      data: { offers_price: 9999 },
    });
  });

  it('updateSaleRecord conserva include de offer y seller', async () => {
    const { repo, prisma } = makeRepo();
    prisma.sale_record.update.mockResolvedValue({ id: 1 });

    await repo.updateSaleRecord(1, { full_name: 'Juan' });

    expect(prisma.sale_record.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { full_name: 'Juan' },
      include: saleInclude,
    });
  });
});
