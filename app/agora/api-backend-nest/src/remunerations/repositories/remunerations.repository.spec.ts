import {
  employeeInclude,
  payrollRunInclude,
  RemunerationsRepository,
} from './remunerations.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $transaction: jest.fn(),
    employee_profile: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    holiday_calendar: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    commission_point_tier: {
      findMany: jest.fn(),
    },
    commission_package: {
      findMany: jest.fn(),
    },
    payroll_run: {
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    legal_deduction_rule: {
      findMany: jest.fn(),
    },
    sale_record: {
      findMany: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new RemunerationsRepository(prisma),
    prisma: prisma as any,
  };
}

describe('RemunerationsRepository', () => {
  it('runInTransaction pasa options solo cuando se informan', async () => {
    const { repo, prisma } = makeRepo();
    const fn = jest.fn();
    prisma.$transaction.mockResolvedValue('ok');

    await repo.runInTransaction(fn as any);
    await repo.runInTransaction(fn as any, {
      isolationLevel: 'Serializable' as any,
    });

    expect(prisma.$transaction).toHaveBeenNthCalledWith(1, fn);
    expect(prisma.$transaction).toHaveBeenNthCalledWith(2, fn, {
      isolationLevel: 'Serializable',
    });
  });

  it('findActiveEmployeeProfiles filtra ACTIVE y conserva include y orden', async () => {
    const { repo, prisma } = makeRepo();
    prisma.employee_profile.findMany.mockResolvedValue([]);

    await repo.findActiveEmployeeProfiles();

    expect(prisma.employee_profile.findMany).toHaveBeenCalledWith({
      where: { status: 'ACTIVE' },
      include: employeeInclude,
      orderBy: [{ role_type: 'asc' }, { id: 'asc' }],
    });
  });

  it('replaceHolidaysForYear ejecuta deleteMany + createMany dentro de una transacción de arreglo', async () => {
    const { repo, prisma } = makeRepo();
    prisma.holiday_calendar.deleteMany.mockReturnValue('delete-op');
    prisma.holiday_calendar.createMany.mockReturnValue('create-op');
    prisma.$transaction.mockResolvedValue(['delete-result', 'create-result']);

    await repo.replaceHolidaysForYear(2026, [
      {
        year: 2026,
        date: new Date('2026-09-18T00:00:00.000Z'),
        name: 'Fiestas Patrias',
        paid: true,
        active: true,
      },
    ] as any);

    expect(prisma.holiday_calendar.deleteMany).toHaveBeenCalledWith({
      where: { year: 2026 },
    });
    expect(prisma.holiday_calendar.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          year: 2026,
          name: 'Fiestas Patrias',
          paid: true,
          active: true,
        }),
      ],
    });
    expect(prisma.$transaction).toHaveBeenCalledWith([
      'delete-op',
      'create-op',
    ]);
  });

  it('findPointTierOverlapCandidates omite exclusión cuando no recibe excludeId', async () => {
    const { repo, prisma } = makeRepo();
    prisma.commission_point_tier.findMany.mockResolvedValue([]);

    await repo.findPointTierOverlapCandidates();

    expect(prisma.commission_point_tier.findMany).toHaveBeenCalledWith({
      where: {
        active: true,
        id: undefined,
      },
      select: { id: true, label: true, min_points: true, max_points: true },
    });
  });

  it('findPointTierOverlapCandidates excluye el id actual cuando se informa', async () => {
    const { repo, prisma } = makeRepo();
    prisma.commission_point_tier.findMany.mockResolvedValue([]);

    await repo.findPointTierOverlapCandidates(7);

    expect(prisma.commission_point_tier.findMany).toHaveBeenCalledWith({
      where: {
        active: true,
        id: { not: 7 },
      },
      select: { id: true, label: true, min_points: true, max_points: true },
    });
  });

  it('findRecentApprovedCommissionPackages limita a 12 y ordena por periodo de pago descendente', async () => {
    const { repo, prisma } = makeRepo();
    prisma.commission_package.findMany.mockResolvedValue([]);

    await repo.findRecentApprovedCommissionPackages(2026);

    expect(prisma.commission_package.findMany).toHaveBeenCalledWith({
      where: {
        status: { in: ['APPROVED', 'PACKAGED', 'LIQUIDATED'] },
        payment_year: { lte: 2026 },
      },
      orderBy: [
        { payment_year: 'desc' },
        { payment_month: 'desc' },
        { id: 'desc' },
      ],
      take: 12,
    });
  });

  it('createPayrollRun conserva el include detallado de employee_results y components', async () => {
    const { repo, prisma } = makeRepo();
    prisma.payroll_run.create.mockResolvedValue({ id: 1 });
    const tx = prisma;

    await repo.createPayrollRun(
      { year: 2026, month: 7, status: 'DRAFT' } as any,
      tx as any,
    );

    expect(prisma.payroll_run.create).toHaveBeenCalledWith({
      data: { year: 2026, month: 7, status: 'DRAFT' },
      include: payrollRunInclude,
    });
  });

  it('updatePayrollRunWithEmployees conserva el include detallado al actualizar', async () => {
    const { repo, prisma } = makeRepo();
    prisma.payroll_run.update.mockResolvedValue({ id: 4 });
    const tx = prisma;

    await repo.updatePayrollRunWithEmployees(
      4,
      { status: 'CALCULATED' } as any,
      tx as any,
    );

    expect(prisma.payroll_run.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { status: 'CALCULATED' },
      include: payrollRunInclude,
    });
  });

  it('findApplicableLegalDeductionRules filtra por vigencia activa con effective_to null o futura', async () => {
    const { repo, prisma } = makeRepo();
    prisma.legal_deduction_rule.findMany.mockResolvedValue([]);
    const periodDate = new Date('2026-07-01T00:00:00.000Z');

    await repo.findApplicableLegalDeductionRules(periodDate);

    expect(prisma.legal_deduction_rule.findMany).toHaveBeenCalledWith({
      where: {
        active: true,
        effective_from: { lte: periodDate },
        OR: [{ effective_to: null }, { effective_to: { gte: periodDate } }],
      },
      orderBy: [{ effective_from: 'desc' }, { id: 'desc' }],
    });
  });

  it('findSalesForCommercialPeriod filtra ventas no borradas por sellers y rango, con select acotado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.sale_record.findMany.mockResolvedValue([]);
    const start = new Date('2026-07-01T00:00:00.000Z');
    const end = new Date('2026-08-01T00:00:00.000Z');

    await repo.findSalesForCommercialPeriod([7, 9], start, end);

    expect(prisma.sale_record.findMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        seller_user_id: { in: [7, 9] },
        fecha: {
          gte: start,
          lt: end,
        },
      },
      select: {
        seller_user_id: true,
        points: true,
        offers_price: true,
      },
    });
  });
});
