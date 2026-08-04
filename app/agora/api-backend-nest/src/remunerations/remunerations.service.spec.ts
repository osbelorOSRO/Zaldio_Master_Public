import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  CommissionPackageLifecycle,
  PayrollCommissionEligibility,
  PayrollRunLifecycle,
  PayrollSequencePolicy,
  RemunerationsService,
  VacationDomainBoundary,
  resolvePreviousPayrollPeriod,
} from './remunerations.service';
import { RemunerationsRepository } from './repositories/remunerations.repository';

const prisma = {
  usuarios: { findFirst: jest.fn() },
  employee_profile: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  commission_point_tier: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  legal_deduction_rule: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  sale_record: {
    findMany: jest.fn(),
  },
  commission_package: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  payroll_run: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  payroll_employee_result: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    deleteMany: jest.fn(),
    update: jest.fn(),
  },
  payroll_component: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  vacation_period: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  holiday_calendar: {
    findMany: jest.fn(),
    count: jest.fn(),
    deleteMany: jest.fn(),
    createMany: jest.fn(),
  },
  employee_salary_history: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  employee_previsiones_history: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  employee_vacation_legal_period: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  employee_vacation_request: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
};

prisma.$transaction.mockImplementation((operations: unknown) =>
  Array.isArray(operations)
    ? Promise.all(operations)
    : (operations as (tx: typeof prisma) => Promise<unknown>)(prisma),
);

describe('RemunerationsService', () => {
  let service: RemunerationsService;

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((operations: unknown) =>
      Array.isArray(operations)
        ? Promise.all(operations)
        : (operations as (tx: typeof prisma) => Promise<unknown>)(prisma),
    );
    service = new RemunerationsService(
      new RemunerationsRepository(prisma as never),
    );
  });

  it('lista perfiles laborales con usuario y supervisor', async () => {
    prisma.employee_profile.findMany.mockResolvedValue([{ id: 1 }]);

    const result = await service.listEmployeeProfiles();

    expect(result).toEqual([{ id: 1 }]);
    expect(prisma.employee_profile.findMany).toHaveBeenCalledWith({
      include: expect.objectContaining({
        user: expect.any(Object),
        supervisor: expect.any(Object),
      }),
      orderBy: [{ status: 'asc' }, { id: 'asc' }],
    });
  });

  it('crea o actualiza perfil laboral para usuario activo', async () => {
    prisma.usuarios.findFirst.mockResolvedValueOnce({ id: 7 });
    prisma.employee_profile.upsert.mockResolvedValue({ id: 3, user_id: 7 });

    const result = await service.upsertEmployeeProfile({
      user_id: 7,
      status: 'ACTIVE',
      role_type: 'SELLER',
      weekly_hours: 20,
      base_salary: 270000,
      fixed_gratification: 12000,
      health_provider: ' Fonasa ',
    });

    expect(result).toEqual({ id: 3, user_id: 7 });
    expect(prisma.usuarios.findFirst).toHaveBeenCalledWith({
      where: { id: 7, cancelado: false },
      select: { id: true },
    });
    expect(prisma.employee_profile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { user_id: 7 },
        create: expect.objectContaining({
          user_id: 7,
          health_provider: 'Fonasa',
        }),
        update: expect.objectContaining({
          user_id: 7,
          health_provider: 'Fonasa',
        }),
      }),
    );
  });

  it('rechaza usuario inexistente o cancelado', async () => {
    prisma.usuarios.findFirst.mockResolvedValue(null);

    await expect(
      service.upsertEmployeeProfile({ user_id: 99 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechaza supervisor igual al colaborador', async () => {
    prisma.usuarios.findFirst.mockResolvedValueOnce({ id: 7 });

    await expect(
      service.upsertEmployeeProfile({ user_id: 7, supervisor_user_id: 7 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza supervisor inexistente o cancelado', async () => {
    prisma.usuarios.findFirst
      .mockResolvedValueOnce({ id: 7 })
      .mockResolvedValueOnce(null);

    await expect(
      service.upsertEmployeeProfile({ user_id: 7, supervisor_user_id: 8 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('elimina perfil laboral existente', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 4 });
    prisma.employee_profile.delete.mockResolvedValue({ id: 4 });

    await expect(service.deleteEmployeeProfile(7)).resolves.toEqual({
      ok: true,
      userId: 7,
    });
    expect(prisma.employee_profile.delete).toHaveBeenCalledWith({
      where: { user_id: 7 },
    });
  });

  it('rechaza eliminar perfil inexistente', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue(null);

    await expect(service.deleteEmployeeProfile(7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('agrega historial salarial y sincroniza snapshot vigente', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_salary_history.create.mockResolvedValue({
      id: 1,
      employee_profile_id: 11,
      effective_from: new Date('2026-07-01T00:00:00Z'),
      base_salary: 300000,
      fixed_gratification: 25000,
      notes: 'Ajuste julio',
      created_at: new Date('2026-07-01T12:00:00Z'),
    });
    prisma.employee_salary_history.findFirst.mockResolvedValue({
      base_salary: 300000,
      fixed_gratification: 25000,
    });
    prisma.employee_profile.update.mockResolvedValue({});

    const result = await service.addSalaryHistoryEntry(7, {
      effective_from: '2026-07-01',
      base_salary: 300000,
      fixed_gratification: 25000,
      notes: ' Ajuste julio ',
    });

    expect(result).toEqual(
      expect.objectContaining({
        id: 1,
        employee_profile_id: 11,
        effective_from: '2026-07-01',
        base_salary: 300000,
        fixed_gratification: 25000,
        notes: 'Ajuste julio',
      }),
    );
    expect(prisma.employee_salary_history.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        employee_profile_id: 11,
        effective_from: new Date('2026-07-01'),
        base_salary: 300000,
        fixed_gratification: 25000,
        notes: 'Ajuste julio',
      }),
    });
    expect(prisma.employee_profile.update).toHaveBeenCalledWith({
      where: { id: 11 },
      data: { base_salary: 300000, fixed_gratification: 25000 },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('borra historial salarial solo si queda otro registro y recalcula snapshot', async () => {
    prisma.employee_salary_history.findUnique.mockResolvedValue({
      id: 3,
      employee_profile_id: 11,
    });
    prisma.employee_salary_history.count.mockResolvedValue(2);
    prisma.employee_salary_history.delete.mockResolvedValue({});
    prisma.employee_salary_history.findFirst.mockResolvedValue({
      base_salary: 280000,
      fixed_gratification: 18000,
    });
    prisma.employee_profile.update.mockResolvedValue({});

    await expect(service.deleteSalaryHistoryEntry(3)).resolves.toEqual({
      ok: true,
      id: 3,
    });

    expect(prisma.employee_salary_history.delete).toHaveBeenCalledWith({
      where: { id: 3 },
    });
    expect(prisma.employee_profile.update).toHaveBeenCalledWith({
      where: { id: 11 },
      data: { base_salary: 280000, fixed_gratification: 18000 },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('rechaza borrar el unico historial salarial', async () => {
    prisma.employee_salary_history.findUnique.mockResolvedValue({
      id: 3,
      employee_profile_id: 11,
    });
    prisma.employee_salary_history.count.mockResolvedValue(1);

    await expect(service.deleteSalaryHistoryEntry(3)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.employee_salary_history.delete).not.toHaveBeenCalled();
    expect(prisma.employee_profile.update).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('propaga fallo de snapshot salarial para permitir rollback transaccional', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_salary_history.create.mockResolvedValue({
      id: 1,
      employee_profile_id: 11,
      effective_from: new Date('2026-07-01T00:00:00Z'),
      base_salary: 300000,
      fixed_gratification: 25000,
      notes: null,
      created_at: new Date('2026-07-01T12:00:00Z'),
    });
    prisma.employee_salary_history.findFirst.mockResolvedValue({
      base_salary: 300000,
      fixed_gratification: 25000,
    });
    prisma.employee_profile.update.mockRejectedValue(
      new Error('snapshot failed'),
    );

    await expect(
      service.addSalaryHistoryEntry(7, {
        effective_from: '2026-07-01',
        base_salary: 300000,
        fixed_gratification: 25000,
      }),
    ).rejects.toThrow('snapshot failed');

    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('agrega historial previsional normalizando texto y sincroniza snapshot', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_previsiones_history.create.mockResolvedValue({
      id: 5,
      employee_profile_id: 11,
      effective_from: new Date('2026-07-01T00:00:00Z'),
      health_provider: 'Fonasa',
      pension_provider: 'AFP Uno',
      compensation_fund: 'Caja Los Andes',
      unemployment_insurance: 'AFC',
      mutual_provider: 'ACHS',
      notes: 'Cambio previsional',
      created_at: new Date('2026-07-01T12:00:00Z'),
    });
    prisma.employee_previsiones_history.findFirst.mockResolvedValue({
      health_provider: 'Fonasa',
      pension_provider: 'AFP Uno',
      compensation_fund: 'Caja Los Andes',
      unemployment_insurance: 'AFC',
      mutual_provider: 'ACHS',
    });
    prisma.employee_profile.update.mockResolvedValue({});

    const result = await service.addPrevisionesHistoryEntry(7, {
      effective_from: '2026-07-01',
      health_provider: ' Fonasa ',
      pension_provider: ' AFP Uno ',
      compensation_fund: ' Caja Los Andes ',
      unemployment_insurance: ' AFC ',
      mutual_provider: ' ACHS ',
      notes: ' Cambio previsional ',
    });

    expect(result).toEqual(
      expect.objectContaining({
        id: 5,
        health_provider: 'Fonasa',
        pension_provider: 'AFP Uno',
        compensation_fund: 'Caja Los Andes',
        unemployment_insurance: 'AFC',
        mutual_provider: 'ACHS',
      }),
    );
    expect(prisma.employee_previsiones_history.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        employee_profile_id: 11,
        health_provider: 'Fonasa',
        pension_provider: 'AFP Uno',
        compensation_fund: 'Caja Los Andes',
        unemployment_insurance: 'AFC',
        mutual_provider: 'ACHS',
        notes: 'Cambio previsional',
      }),
    });
    expect(prisma.employee_profile.update).toHaveBeenCalledWith({
      where: { id: 11 },
      data: {
        health_provider: 'Fonasa',
        pension_provider: 'AFP Uno',
        compensation_fund: 'Caja Los Andes',
        unemployment_insurance: 'AFC',
        mutual_provider: 'ACHS',
      },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('borra historial previsional solo si queda otro registro y recalcula snapshot', async () => {
    prisma.employee_previsiones_history.findUnique.mockResolvedValue({
      id: 6,
      employee_profile_id: 11,
    });
    prisma.employee_previsiones_history.count.mockResolvedValue(2);
    prisma.employee_previsiones_history.delete.mockResolvedValue({});
    prisma.employee_previsiones_history.findFirst.mockResolvedValue({
      health_provider: 'Isapre',
      pension_provider: 'AFP Modelo',
      compensation_fund: null,
      unemployment_insurance: 'AFC',
      mutual_provider: null,
    });
    prisma.employee_profile.update.mockResolvedValue({});

    await expect(service.deletePrevisionesHistoryEntry(6)).resolves.toEqual({
      ok: true,
      id: 6,
    });

    expect(prisma.employee_previsiones_history.delete).toHaveBeenCalledWith({
      where: { id: 6 },
    });
    expect(prisma.employee_profile.update).toHaveBeenCalledWith({
      where: { id: 11 },
      data: {
        health_provider: 'Isapre',
        pension_provider: 'AFP Modelo',
        compensation_fund: null,
        unemployment_insurance: 'AFC',
        mutual_provider: null,
      },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('rechaza borrar el unico historial previsional', async () => {
    prisma.employee_previsiones_history.findUnique.mockResolvedValue({
      id: 6,
      employee_profile_id: 11,
    });
    prisma.employee_previsiones_history.count.mockResolvedValue(1);

    await expect(
      service.deletePrevisionesHistoryEntry(6),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.employee_previsiones_history.delete).not.toHaveBeenCalled();
    expect(prisma.employee_profile.update).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('propaga fallo de snapshot previsional para permitir rollback transaccional', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_previsiones_history.create.mockResolvedValue({
      id: 5,
      employee_profile_id: 11,
      effective_from: new Date('2026-07-01T00:00:00Z'),
      health_provider: 'Fonasa',
      pension_provider: 'AFP Uno',
      compensation_fund: null,
      unemployment_insurance: null,
      mutual_provider: null,
      notes: null,
      created_at: new Date('2026-07-01T12:00:00Z'),
    });
    prisma.employee_previsiones_history.findFirst.mockResolvedValue({
      health_provider: 'Fonasa',
      pension_provider: 'AFP Uno',
      compensation_fund: null,
      unemployment_insurance: null,
      mutual_provider: null,
    });
    prisma.employee_profile.update.mockRejectedValue(
      new Error('snapshot failed'),
    );

    await expect(
      service.addPrevisionesHistoryEntry(7, {
        effective_from: '2026-07-01',
        health_provider: 'Fonasa',
        pension_provider: 'AFP Uno',
      }),
    ).rejects.toThrow('snapshot failed');

    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it('crea periodo legal de vacaciones', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_vacation_legal_period.create.mockResolvedValue({
      id: 10,
      employee_profile_id: 11,
      period_start: new Date('2026-01-01T00:00:00Z'),
      period_end: new Date('2026-12-31T00:00:00Z'),
      total_days: 15,
      notes: 'Periodo anual',
      created_at: new Date('2026-01-01T12:00:00Z'),
      requests: [],
    });

    const result = await service.createVacationLegalPeriod(7, {
      period_start: '2026-01-01',
      period_end: '2026-12-31',
      total_days: 15,
      notes: ' Periodo anual ',
    });

    expect(result).toEqual(
      expect.objectContaining({
        id: 10,
        employee_profile_id: 11,
        period_start: '2026-01-01',
        period_end: '2026-12-31',
        total_days: 15,
        days_used: 0,
        days_available: 15,
      }),
    );
    expect(prisma.employee_vacation_legal_period.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        employee_profile_id: 11,
        total_days: 15,
        notes: 'Periodo anual',
      }),
      include: { requests: true },
    });
  });

  it('crea solicitud de vacaciones con cupo exacto descontando dias habiles', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_vacation_legal_period.findUnique.mockResolvedValue({
      id: 10,
      employee_profile_id: 11,
      period_start: new Date('2026-01-01T00:00:00Z'),
      period_end: new Date('2026-12-31T00:00:00Z'),
      total_days: 3,
      notes: null,
      created_at: new Date('2026-01-01T12:00:00Z'),
      requests: [
        {
          id: 1,
          legal_period_id: 10,
          employee_profile_id: 11,
          start_date: new Date('2026-07-01T00:00:00Z'),
          end_date: new Date('2026-07-03T00:00:00Z'),
          working_days_count: 1,
          status: 'ACTIVE',
          notes: null,
          created_at: new Date('2026-07-01T12:00:00Z'),
        },
      ],
    });
    prisma.holiday_calendar.findMany.mockResolvedValue([]);
    prisma.employee_vacation_request.create.mockResolvedValue({});
    prisma.employee_vacation_legal_period.findUniqueOrThrow.mockResolvedValue({
      id: 10,
      employee_profile_id: 11,
      period_start: new Date('2026-01-01T00:00:00Z'),
      period_end: new Date('2026-12-31T00:00:00Z'),
      total_days: 3,
      notes: null,
      created_at: new Date('2026-01-01T12:00:00Z'),
      requests: [
        {
          id: 1,
          legal_period_id: 10,
          employee_profile_id: 11,
          start_date: new Date('2026-07-01T00:00:00Z'),
          end_date: new Date('2026-07-03T00:00:00Z'),
          working_days_count: 1,
          status: 'ACTIVE',
          notes: null,
          created_at: new Date('2026-07-01T12:00:00Z'),
        },
        {
          id: 2,
          legal_period_id: 10,
          employee_profile_id: 11,
          start_date: new Date('2026-07-07T00:00:00Z'),
          end_date: new Date('2026-07-08T00:00:00Z'),
          working_days_count: 2,
          status: 'ACTIVE',
          notes: 'Cupo exacto',
          created_at: new Date('2026-07-06T12:00:00Z'),
        },
      ],
    });

    const result = await service.createVacationRequest(7, {
      legal_period_id: 10,
      start_date: '2026-07-07',
      end_date: '2026-07-08',
      notes: ' Cupo exacto ',
    });

    expect(result.days_used).toBe(3);
    expect(result.days_available).toBe(0);
    expect(prisma.employee_vacation_request.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        legal_period_id: 10,
        employee_profile_id: 11,
        working_days_count: 2,
        status: 'ACTIVE',
        notes: 'Cupo exacto',
      }),
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(prisma.vacation_period.create).not.toHaveBeenCalled();
  });

  it('documenta que vacaciones legales y bono vacaciones son fronteras independientes', () => {
    expect(VacationDomainBoundary).toEqual({
      legalRequestsCreateBonusPeriods: false,
      bonusPeriodsConsumeLegalEntitlement: false,
    });
  });

  it('rechaza solicitud de vacaciones que excede cupo legal', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_vacation_legal_period.findUnique.mockResolvedValue({
      id: 10,
      employee_profile_id: 11,
      total_days: 2,
      requests: [{ working_days_count: 1, status: 'ACTIVE' }],
    });
    prisma.holiday_calendar.findMany.mockResolvedValue([]);

    await expect(
      service.createVacationRequest(7, {
        legal_period_id: 10,
        start_date: '2026-07-07',
        end_date: '2026-07-08',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.employee_vacation_request.create).not.toHaveBeenCalled();
  });

  it('rechaza solicitud de vacaciones sin dias habiles', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });
    prisma.employee_vacation_legal_period.findUnique.mockResolvedValue({
      id: 10,
      employee_profile_id: 11,
      total_days: 15,
      requests: [],
    });
    prisma.holiday_calendar.findMany.mockResolvedValue([]);

    await expect(
      service.createVacationRequest(7, {
        legal_period_id: 10,
        start_date: '2026-07-05',
        end_date: '2026-07-05',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.employee_vacation_request.create).not.toHaveBeenCalled();
  });

  it('rechaza solicitud de vacaciones con fechas invertidas o periodo ajeno', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({ id: 11 });

    await expect(
      service.createVacationRequest(7, {
        legal_period_id: 10,
        start_date: '2026-07-08',
        end_date: '2026-07-07',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.employee_vacation_legal_period.findUnique.mockResolvedValueOnce({
      id: 10,
      employee_profile_id: 99,
      total_days: 15,
      requests: [],
    });
    prisma.holiday_calendar.findMany.mockResolvedValue([]);

    await expect(
      service.createVacationRequest(7, {
        legal_period_id: 10,
        start_date: '2026-07-06',
        end_date: '2026-07-07',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('anula solicitud de vacaciones activa', async () => {
    prisma.employee_vacation_request.findUnique.mockResolvedValue({
      id: 12,
      status: 'ACTIVE',
    });
    prisma.employee_vacation_request.update.mockResolvedValue({});

    await expect(service.annulVacationRequest(12)).resolves.toEqual({
      ok: true,
      id: 12,
    });
    expect(prisma.employee_vacation_request.update).toHaveBeenCalledWith({
      where: { id: 12 },
      data: { status: 'ANNULLED' },
    });
  });

  it('crea periodo de vacaciones para bono mensual', async () => {
    prisma.employee_profile.findUnique.mockResolvedValue({
      id: 11,
      user_id: 7,
    });
    prisma.vacation_period.create.mockResolvedValue({
      id: 20,
      employee_profile_id: 11,
      user_id: 7,
      start_date: new Date('2026-08-17T00:00:00Z'),
      end_date: new Date('2026-08-21T00:00:00Z'),
      status: 'ACTIVE',
      notes: 'Bono vacaciones',
      created_at: new Date('2026-08-01T00:00:00Z'),
      updated_at: new Date('2026-08-01T00:00:00Z'),
    });

    const result = await service.createVacationPeriod({
      user_id: 7,
      start_date: '2026-08-17',
      end_date: '2026-08-21',
      notes: ' Bono vacaciones ',
    });

    expect(result).toEqual(
      expect.objectContaining({
        id: 20,
        user_id: 7,
        employee_profile_id: 11,
        start_date: '2026-08-17',
        end_date: '2026-08-21',
        status: 'ACTIVE',
        notes: 'Bono vacaciones',
      }),
    );
    expect(prisma.vacation_period.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        employee_profile_id: 11,
        user_id: 7,
        notes: 'Bono vacaciones',
      }),
    });
    expect(prisma.employee_vacation_request.create).not.toHaveBeenCalled();
  });

  it('anula periodo de vacaciones para bono mensual', async () => {
    prisma.vacation_period.findUnique.mockResolvedValue({
      id: 20,
      employee_profile_id: 11,
      user_id: 7,
      start_date: new Date('2026-08-17T00:00:00Z'),
      end_date: new Date('2026-08-21T00:00:00Z'),
      status: 'ACTIVE',
      notes: null,
      created_at: new Date('2026-08-01T00:00:00Z'),
      updated_at: new Date('2026-08-01T00:00:00Z'),
    });
    prisma.vacation_period.update.mockResolvedValue({
      id: 20,
      employee_profile_id: 11,
      user_id: 7,
      start_date: new Date('2026-08-17T00:00:00Z'),
      end_date: new Date('2026-08-21T00:00:00Z'),
      status: 'ANNULLED',
      notes: null,
      created_at: new Date('2026-08-01T00:00:00Z'),
      updated_at: new Date('2026-08-01T00:00:00Z'),
    });

    const result = await service.annulVacationPeriod(20);

    expect(result.status).toBe('ANNULLED');
    expect(prisma.vacation_period.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: { status: 'ANNULLED' },
    });
  });

  it('lista tramos de puntos mapeando Decimal a number', async () => {
    prisma.commission_point_tier.findMany.mockResolvedValue([
      {
        id: 1,
        label: 'Tramo 1',
        min_points: '20.00',
        max_points: '24.75',
        bonus_amount: 50000,
        active: true,
        created_at: new Date('2026-06-01T00:00:00Z'),
        updated_at: new Date('2026-06-01T00:00:00Z'),
      },
    ]);

    const result = await service.listPointTiers();

    expect(result[0]).toEqual(
      expect.objectContaining({
        min_points: 20,
        max_points: 24.75,
        bonus_amount: 50000,
      }),
    );
    expect(prisma.commission_point_tier.findMany).toHaveBeenCalledWith({
      orderBy: [{ active: 'desc' }, { min_points: 'asc' }, { id: 'asc' }],
    });
  });

  it('crea tramo de puntos activo sin solapamiento', async () => {
    prisma.commission_point_tier.findMany.mockResolvedValue([]);
    prisma.commission_point_tier.create.mockResolvedValue({
      id: 1,
      label: ' Tramo 1 ',
      min_points: '20.00',
      max_points: '24.75',
      bonus_amount: 50000,
      active: true,
      created_at: new Date('2026-06-01T00:00:00Z'),
      updated_at: new Date('2026-06-01T00:00:00Z'),
    });

    await service.createPointTier({
      label: ' Tramo 1 ',
      min_points: 20,
      max_points: 24.75,
      bonus_amount: 50000,
    });

    expect(prisma.commission_point_tier.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ active: true }),
        select: { id: true, label: true, min_points: true, max_points: true },
      }),
    );
    expect(prisma.commission_point_tier.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        label: 'Tramo 1',
        min_points: 20,
        max_points: 24.75,
        bonus_amount: 50000,
        active: true,
      }),
    });
  });

  it('rechaza tramos con incrementos distintos de 0.25', async () => {
    await expect(
      service.createPointTier({
        label: 'Inválido',
        min_points: 20.1,
        max_points: 24.75,
        bonus_amount: 50000,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza tramos activos solapados', async () => {
    prisma.commission_point_tier.findMany.mockResolvedValue([
      { id: 1, label: 'Tramo 1', min_points: '20.00', max_points: '24.75' },
    ]);

    await expect(
      service.createPointTier({
        label: 'Tramo duplicado',
        min_points: 24.5,
        max_points: 29.75,
        bonus_amount: 60000,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('calcula preview comercial mensual con bono móvil y comisión de ventas', async () => {
    prisma.employee_profile.findMany.mockResolvedValue([
      {
        id: 11,
        user_id: 7,
        role_type: 'SELLER',
        supervisor_user_id: null,
        user: {
          id: 7,
          username: 'agent',
          nombre: 'Ana',
          apellido: 'Pérez',
          run: '11111111-1',
        },
        supervisor: null,
      },
    ]);
    prisma.sale_record.findMany.mockResolvedValue([
      { seller_user_id: 7, points: '10.50', offers_price: 30000 },
      { seller_user_id: 7, points: '12.00', offers_price: 40000 },
    ]);
    prisma.commission_point_tier.findMany.mockResolvedValue([
      {
        id: 1,
        label: 'Tramo 1',
        min_points: '20.00',
        max_points: '24.75',
        bonus_amount: 50000,
        active: true,
        created_at: new Date('2026-06-01T00:00:00Z'),
        updated_at: new Date('2026-06-01T00:00:00Z'),
      },
    ]);

    const result = await service.previewCommercialPeriod(2026, 6);

    expect(prisma.sale_record.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          fecha: {
            gte: new Date('2026-06-01T00:00:00.000Z'),
            lt: new Date('2026-07-01T00:00:00.000Z'),
          },
        }),
      }),
    );
    expect(result.employees[0]).toEqual(
      expect.objectContaining({
        user_id: 7,
        full_name: 'Ana Pérez',
        total_points: 22.5,
        commissionable_points: 22.5,
        sales_count: 2,
        gross_sales_commission: 70000,
        sales_commission: 70000,
        point_bonus: 50000,
        commercial_variable: 120000,
        qualifies: true,
        warnings: [],
      }),
    );
    expect(result.totals).toEqual(
      expect.objectContaining({
        total_points: 22.5,
        point_bonus: 50000,
        sales_commission: 70000,
        commercial_variable: 120000,
        sales_count: 2,
      }),
    );
  });

  it('no paga bono ni ventas individuales si no alcanza 20 puntos', async () => {
    prisma.employee_profile.findMany.mockResolvedValue([
      {
        id: 11,
        user_id: 7,
        role_type: 'SELLER',
        supervisor_user_id: null,
        user: {
          id: 7,
          username: 'agent',
          nombre: null,
          apellido: null,
          run: null,
        },
        supervisor: null,
      },
    ]);
    prisma.sale_record.findMany.mockResolvedValue([
      { seller_user_id: 7, points: '19.75', offers_price: 70000 },
    ]);
    prisma.commission_point_tier.findMany.mockResolvedValue([]);

    const result = await service.previewCommercialPeriod(2026, 6);

    expect(result.employees[0]).toEqual(
      expect.objectContaining({
        total_points: 19.75,
        gross_sales_commission: 70000,
        sales_commission: 0,
        point_bonus: 0,
        commercial_variable: 0,
        qualifies: false,
      }),
    );
    expect(result.employees[0].warnings).toContain(
      'No alcanza el mínimo de 20 puntos para comisionar.',
    );
  });

  it('advierte si califica pero no existe tramo activo aplicable', async () => {
    prisma.employee_profile.findMany.mockResolvedValue([
      {
        id: 11,
        user_id: 7,
        role_type: 'SELLER',
        supervisor_user_id: null,
        user: {
          id: 7,
          username: 'agent',
          nombre: null,
          apellido: null,
          run: null,
        },
        supervisor: null,
      },
    ]);
    prisma.sale_record.findMany.mockResolvedValue([
      { seller_user_id: 7, points: '25.00', offers_price: 70000 },
    ]);
    prisma.commission_point_tier.findMany.mockResolvedValue([]);

    const result = await service.previewCommercialPeriod(2026, 6);

    expect(result.employees[0]).toEqual(
      expect.objectContaining({
        point_bonus: 0,
        sales_commission: 70000,
        commercial_variable: 70000,
        tier: null,
        qualifies: true,
      }),
    );
    expect(result.employees[0].warnings).toContain(
      'No existe tramo activo para los puntos comisionables.',
    );
  });

  it('genera paquete comisionable con desfase de un mes al periodo de liquidacion', async () => {
    prisma.commission_package.findUnique.mockResolvedValue(null);
    prisma.employee_profile.findMany.mockResolvedValue([
      {
        id: 11,
        user_id: 7,
        role_type: 'SELLER',
        supervisor_user_id: null,
        user: {
          id: 7,
          username: 'agent',
          nombre: 'Ana',
          apellido: 'Pérez',
          run: '11111111-1',
        },
        supervisor: null,
      },
    ]);
    prisma.sale_record.findMany.mockResolvedValue([
      { seller_user_id: 7, points: '20.00', offers_price: 70000 },
    ]);
    prisma.commission_point_tier.findMany.mockResolvedValue([
      {
        id: 1,
        label: 'Tramo 1',
        min_points: '20.00',
        max_points: '24.75',
        bonus_amount: 50000,
        active: true,
        created_at: new Date('2026-06-01T00:00:00Z'),
        updated_at: new Date('2026-06-01T00:00:00Z'),
      },
    ]);
    prisma.commission_package.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 1,
          origin_year: data.origin_year,
          origin_month: data.origin_month,
          payment_year: data.payment_year,
          payment_month: data.payment_month,
          status: data.status,
          employee_count: data.employee_count,
          sales_count: data.sales_count,
          total_points: data.total_points,
          commissionable_points: data.commissionable_points,
          point_bonus_total: data.point_bonus_total,
          sales_commission_total: data.sales_commission_total,
          commercial_variable_total: data.commercial_variable_total,
          calculated_at: data.calculated_at,
          approved_at: data.approved_at,
          annulled_at: data.annulled_at,
          created_at: new Date('2026-06-28T00:00:00Z'),
          updated_at: new Date('2026-06-28T00:00:00Z'),
          snapshot: data.snapshot,
        }),
    );

    const result = await service.generateCommissionPackage(2026, 6);

    expect(result).toEqual(
      expect.objectContaining({
        origin_year: 2026,
        origin_month: 6,
        payment_year: 2026,
        payment_month: 7,
        status: 'CALCULATED',
        employee_count: 1,
        sales_count: 1,
        total_points: 20,
        point_bonus_total: 50000,
        sales_commission_total: 70000,
        commercial_variable_total: 120000,
      }),
    );
    expect(prisma.commission_package.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        origin_year: 2026,
        origin_month: 6,
        payment_year: 2026,
        payment_month: 7,
        snapshot: expect.objectContaining({
          rules: expect.objectContaining({ delay_months: 1 }),
        }),
      }),
    });
  });

  it('calcula el periodo de pago cruzando año', async () => {
    prisma.commission_package.findUnique.mockResolvedValue(null);
    prisma.employee_profile.findMany.mockResolvedValue([]);
    prisma.commission_point_tier.findMany.mockResolvedValue([]);
    prisma.commission_package.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 1,
          origin_year: data.origin_year,
          origin_month: data.origin_month,
          payment_year: data.payment_year,
          payment_month: data.payment_month,
          status: data.status,
          employee_count: data.employee_count,
          sales_count: data.sales_count,
          total_points: data.total_points,
          commissionable_points: data.commissionable_points,
          point_bonus_total: data.point_bonus_total,
          sales_commission_total: data.sales_commission_total,
          commercial_variable_total: data.commercial_variable_total,
          calculated_at: data.calculated_at,
          approved_at: data.approved_at,
          annulled_at: data.annulled_at,
          created_at: new Date('2026-06-28T00:00:00Z'),
          updated_at: new Date('2026-06-28T00:00:00Z'),
          snapshot: data.snapshot,
        }),
    );

    const result = await service.generateCommissionPackage(2026, 12);

    expect(result).toEqual(
      expect.objectContaining({
        origin_year: 2026,
        origin_month: 12,
        payment_year: 2027,
        payment_month: 1,
      }),
    );
  });

  it('actualiza bono de calidad del paquete y recalcula variable comercial', async () => {
    prisma.commission_package.findUnique.mockResolvedValue({
      id: 1,
      origin_year: 2026,
      origin_month: 6,
      payment_year: 2026,
      payment_month: 7,
      status: 'CALCULATED',
      employee_count: 1,
      sales_count: 1,
      total_points: '20.00',
      commissionable_points: '20.00',
      point_bonus_total: 50000,
      sales_commission_total: 70000,
      commercial_variable_total: 120000,
      calculated_at: new Date('2026-06-28T00:00:00Z'),
      approved_at: null,
      annulled_at: null,
      created_at: new Date('2026-06-28T00:00:00Z'),
      updated_at: new Date('2026-06-28T00:00:00Z'),
      snapshot: {
        preview: {
          employees: [
            {
              user_id: 7,
              employee_profile_id: 11,
              username: 'agent',
              full_name: 'Ana Pérez',
              run: '11111111-1',
              role_type: 'SELLER',
              supervisor_user_id: null,
              supervisor_name: null,
              total_points: 20,
              commissionable_points: 20,
              sales_count: 1,
              gross_sales_commission: 70000,
              sales_commission: 70000,
              point_bonus: 50000,
              quality_bonus: 0,
              commercial_variable: 120000,
              tier: null,
              qualifies: true,
              warnings: [],
            },
          ],
        },
      },
    });
    prisma.commission_package.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 1,
          origin_year: 2026,
          origin_month: 6,
          payment_year: 2026,
          payment_month: 7,
          status: 'CALCULATED',
          employee_count: 1,
          sales_count: 1,
          total_points: '20.00',
          commissionable_points: '20.00',
          point_bonus_total: data.point_bonus_total,
          sales_commission_total: data.sales_commission_total,
          commercial_variable_total: data.commercial_variable_total,
          calculated_at: new Date('2026-06-28T00:00:00Z'),
          approved_at: null,
          annulled_at: null,
          created_at: new Date('2026-06-28T00:00:00Z'),
          updated_at: new Date('2026-06-28T00:00:00Z'),
          snapshot: data.snapshot,
        }),
    );

    const result = await service.updateCommissionPackageQualityBonus({
      packageId: 1,
      employeeProfileId: 11,
      amount: 80000,
    });

    expect(result).toEqual(
      expect.objectContaining({
        quality_bonus_total: 80000,
        commercial_variable_total: 200000,
      }),
    );
    expect(prisma.commission_package.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: expect.objectContaining({
        point_bonus_total: 50000,
        sales_commission_total: 70000,
        commercial_variable_total: 200000,
        snapshot: expect.objectContaining({
          rules: expect.objectContaining({
            quality_bonus_options: [0, 50000, 80000, 100000],
            weekly_rest_base: 'point_bonus + sales_commission + quality_bonus',
          }),
        }),
      }),
    });
  });

  it('bloquea recalcular paquetes aprobados', async () => {
    prisma.commission_package.findUnique.mockResolvedValue({
      id: 1,
      status: 'APPROVED',
    });

    await expect(
      service.generateCommissionPackage(2026, 6),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('evalúa reglas de lifecycle de paquetes comisionables', () => {
    expect(CommissionPackageLifecycle.canRegenerate('CALCULATED')).toBe(true);
    expect(CommissionPackageLifecycle.canRegenerate('ANNULLED')).toBe(true);
    expect(CommissionPackageLifecycle.canRegenerate('APPROVED')).toBe(false);
    expect(CommissionPackageLifecycle.canRegenerate('PACKAGED')).toBe(false);
    expect(CommissionPackageLifecycle.canRegenerate('LIQUIDATED')).toBe(false);

    expect(
      CommissionPackageLifecycle.canApprove(
        'CALCULATED',
        new Date('2026-06-30T23:59:59.999Z'),
        { year: 2026, month: 6 },
      ),
    ).toBe(false);
    expect(
      CommissionPackageLifecycle.canApprove(
        'CALCULATED',
        new Date('2026-07-01T00:00:00.000Z'),
        { year: 2026, month: 6 },
      ),
    ).toBe(true);
    expect(
      CommissionPackageLifecycle.canApprove(
        'APPROVED',
        new Date('2026-07-01T00:00:00.000Z'),
        { year: 2026, month: 6 },
      ),
    ).toBe(false);
    expect(
      CommissionPackageLifecycle.canApprove(
        'CALCULATED',
        new Date('2027-01-01T00:00:00.000Z'),
        { year: 2026, month: 12 },
      ),
    ).toBe(true);

    expect(
      CommissionPackageLifecycle.approvalStartLabel({ year: 2026, month: 12 }),
    ).toBe('01/2027');
    expect(CommissionPackageLifecycle.canAnnul('APPROVED')).toBe(true);
    expect(CommissionPackageLifecycle.canAnnul('LIQUIDATED')).toBe(false);
  });

  it('aprueba solo paquetes calculados', async () => {
    prisma.commission_package.findUnique.mockResolvedValue({
      id: 1,
      origin_year: 2026,
      origin_month: 6,
      status: 'CALCULATED',
    });
    prisma.commission_package.update.mockResolvedValue({
      id: 1,
      origin_year: 2026,
      origin_month: 6,
      payment_year: 2026,
      payment_month: 7,
      status: 'APPROVED',
      employee_count: 1,
      sales_count: 1,
      total_points: '20.00',
      commissionable_points: '20.00',
      point_bonus_total: 50000,
      sales_commission_total: 70000,
      commercial_variable_total: 120000,
      calculated_at: new Date('2026-06-28T00:00:00Z'),
      approved_at: new Date('2026-06-28T00:00:00Z'),
      annulled_at: null,
      created_at: new Date('2026-06-28T00:00:00Z'),
      updated_at: new Date('2026-06-28T00:00:00Z'),
      snapshot: {},
    });

    const result = await service.approveCommissionPackage(1);

    expect(result.status).toBe('APPROVED');
    expect(prisma.commission_package.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: expect.objectContaining({
        status: 'APPROVED',
        approved_at: expect.any(Date),
      }),
    });
  });

  it('lista feriados de un año en orden cronológico', async () => {
    prisma.holiday_calendar.findMany.mockResolvedValue([
      {
        id: 1,
        date: new Date('2026-01-01T00:00:00Z'),
        year: 2026,
        name: 'Año Nuevo',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'feriados-2026',
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
    ]);

    const result = await service.listHolidays(2026);

    expect(result[0]).toEqual(
      expect.objectContaining({
        date: '2026-01-01',
        name: 'Año Nuevo',
        type: 'PUBLIC',
      }),
    );
    expect(prisma.holiday_calendar.findMany).toHaveBeenCalledWith({
      where: { year: 2026 },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
  });

  it('importa CSV de feriados reemplazando el año completo', async () => {
    prisma.holiday_calendar.count.mockResolvedValue(2);
    prisma.holiday_calendar.deleteMany.mockResolvedValue({ count: 2 });
    prisma.holiday_calendar.createMany.mockResolvedValue({ count: 2 });

    const result = await service.importHolidaysCsv({
      year: 2026,
      source_label: 'carga-test',
      csv: [
        'fecha,nombre,tipo,pagado,activo,fuente',
        '2026-01-01,Año Nuevo,PUBLIC,true,true,',
        '2026-04-03,Viernes Santo,RELIGIOUS,si,true,feriados-2026',
      ].join('\n'),
    });

    expect(result).toEqual({
      year: 2026,
      imported: 2,
      replaced: true,
    });
    expect(prisma.holiday_calendar.deleteMany).toHaveBeenCalledWith({
      where: { year: 2026 },
    });
    expect(prisma.holiday_calendar.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          date: new Date('2026-01-01T00:00:00Z'),
          year: 2026,
          name: 'Año Nuevo',
          type: 'PUBLIC',
          paid: true,
          active: true,
          source_label: 'carga-test',
        }),
        expect.objectContaining({
          date: new Date('2026-04-03T00:00:00Z'),
          source_label: 'feriados-2026',
        }),
      ],
    });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('rechaza CSV de feriados con fecha fuera del año indicado', async () => {
    await expect(
      service.importHolidaysCsv({
        year: 2026,
        csv: [
          'fecha,nombre,tipo,pagado,activo,fuente',
          '2027-01-01,Año Nuevo,PUBLIC,true,true,feriados-2027',
        ].join('\n'),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.holiday_calendar.deleteMany).not.toHaveBeenCalled();
    expect(prisma.holiday_calendar.createMany).not.toHaveBeenCalled();
  });

  it('calcula resumen mensual excluyendo sábados y sin duplicar domingo feriado', async () => {
    prisma.holiday_calendar.findMany.mockResolvedValue([
      {
        id: 1,
        date: new Date('2026-06-20T00:00:00Z'),
        year: 2026,
        name: 'Feriado sábado ignorado',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
      {
        id: 2,
        date: new Date('2026-06-21T00:00:00Z'),
        year: 2026,
        name: 'Feriado domingo no duplicado',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
      {
        id: 3,
        date: new Date('2026-06-29T00:00:00Z'),
        year: 2026,
        name: 'Feriado lunes',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
    ]);

    const result = await service.getMonthlyCalendarSummary(2026, 6);

    expect(result).toEqual(
      expect.objectContaining({
        labor_days_count: 21,
        sundays_count: 4,
        saturdays_excluded_count: 4,
        paid_weekday_holidays_count: 1,
        ignored_saturday_holidays_count: 1,
        payable_non_working_days_count: 5,
      }),
    );
    expect(result.labor_days).not.toContain('2026-06-20');
    expect(result.labor_days).not.toContain('2026-06-21');
    expect(result.labor_days).not.toContain('2026-06-29');
    expect(result.payable_non_working_days).toEqual([
      '2026-06-07',
      '2026-06-14',
      '2026-06-21',
      '2026-06-28',
      '2026-06-29',
    ]);
    expect(result.ignored_saturday_holidays[0]).toEqual(
      expect.objectContaining({ date: '2026-06-20' }),
    );
  });

  it('consulta solo feriados activos y pagados del mes', async () => {
    prisma.holiday_calendar.findMany.mockResolvedValue([]);

    await service.getMonthlyCalendarSummary(2026, 6);

    expect(prisma.holiday_calendar.findMany).toHaveBeenCalledWith({
      where: {
        active: true,
        paid: true,
        date: {
          gte: new Date('2026-06-01T00:00:00Z'),
          lt: new Date('2026-07-01T00:00:00Z'),
        },
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
  });

  it('calcula preview de semana corrida desde snapshot del paquete', async () => {
    prisma.commission_package.findUnique.mockResolvedValue({
      id: 1,
      origin_year: 2026,
      origin_month: 6,
      payment_year: 2026,
      payment_month: 7,
      status: 'APPROVED',
      snapshot: {
        preview: {
          employees: [
            {
              user_id: 7,
              employee_profile_id: 11,
              username: 'agent',
              full_name: 'Ana Pérez',
              run: '11111111-1',
              point_bonus: 50000,
              sales_commission: 70000,
              quality_bonus: 80000,
            },
          ],
        },
      },
    });
    prisma.holiday_calendar.findMany.mockResolvedValue([
      {
        id: 1,
        date: new Date('2026-07-20T00:00:00Z'),
        year: 2026,
        name: 'Feriado lunes',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
    ]);

    const result = await service.previewWeeklyRest(1);

    // Junio 2026: 22 días laborales; 4 domingos pagables.
    // semana_corrida = round((50000+70000+80000) / 22 * 4) = 36364
    expect(result).toEqual(
      expect.objectContaining({
        package_id: 1,
        payment_year: 2026,
        payment_month: 7,
        labor_days_count: 22,
        payable_non_working_days_count: 4,
        totals: {
          point_bonus: 50000,
          sales_commission: 70000,
          quality_bonus: 80000,
          commercial_variable: 200000,
          weekly_rest: 36364,
        },
      }),
    );
    expect(result.employees[0]).toEqual(
      expect.objectContaining({
        user_id: 7,
        quality_bonus: 80000,
        commercial_variable: 200000,
        weekly_rest: 36364,
      }),
    );
    expect(prisma.sale_record.findMany).not.toHaveBeenCalled();
  });

  it('calcula semana corrida de mayo con calendario del periodo comercial', async () => {
    prisma.commission_package.findUnique.mockResolvedValue({
      id: 1,
      origin_year: 2026,
      origin_month: 5,
      payment_year: 2026,
      payment_month: 6,
      status: 'APPROVED',
      snapshot: {
        preview: {
          employees: [
            {
              user_id: 7,
              employee_profile_id: 11,
              username: 'agent',
              full_name: 'Ana Pérez',
              run: '11111111-1',
              point_bonus: 50000,
              sales_commission: 72000,
              quality_bonus: 100000,
            },
          ],
        },
      },
    });
    prisma.holiday_calendar.findMany.mockResolvedValue([
      {
        id: 1,
        date: new Date('2026-05-01T00:00:00Z'),
        year: 2026,
        name: 'Día del Trabajador',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-05-01T00:00:00Z'),
        updated_at: new Date('2026-05-01T00:00:00Z'),
      },
      {
        id: 2,
        date: new Date('2026-05-21T00:00:00Z'),
        year: 2026,
        name: 'Glorias Navales',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-05-01T00:00:00Z'),
        updated_at: new Date('2026-05-01T00:00:00Z'),
      },
    ]);

    const result = await service.previewWeeklyRest(1);

    expect(prisma.holiday_calendar.findMany).toHaveBeenCalledWith({
      where: {
        active: true,
        paid: true,
        date: {
          gte: new Date('2026-05-01T00:00:00Z'),
          lt: new Date('2026-06-01T00:00:00Z'),
        },
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    expect(result).toEqual(
      expect.objectContaining({
        origin_year: 2026,
        origin_month: 5,
        payment_year: 2026,
        payment_month: 6,
        labor_days_count: 19,
        payable_non_working_days_count: 7,
        totals: expect.objectContaining({
          commercial_variable: 222000,
          weekly_rest: 81789,
        }),
      }),
    );
  });

  it('calcula semana corrida cero si la variable comercial es cero', async () => {
    prisma.commission_package.findUnique.mockResolvedValue({
      id: 1,
      origin_year: 2026,
      origin_month: 6,
      payment_year: 2026,
      payment_month: 7,
      status: 'CALCULATED',
      snapshot: {
        preview: {
          employees: [
            {
              user_id: 7,
              employee_profile_id: 11,
              username: 'agent',
              full_name: 'Ana Pérez',
              run: null,
              point_bonus: 0,
              sales_commission: 0,
            },
          ],
        },
      },
    });
    prisma.holiday_calendar.findMany.mockResolvedValue([]);

    const result = await service.previewWeeklyRest(1);

    expect(result.employees[0].weekly_rest).toBe(0);
    expect(result.totals.weekly_rest).toBe(0);
  });

  it('rechaza preview de semana corrida sobre paquete anulado', async () => {
    prisma.commission_package.findUnique.mockResolvedValue({
      id: 1,
      status: 'ANNULLED',
    });

    await expect(service.previewWeeklyRest(1)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('calcula preview mensual de remuneraciones con paquete comisionable pagable', async () => {
    prisma.employee_profile.findMany.mockResolvedValue([
      {
        id: 11,
        user_id: 7,
        status: 'ACTIVE',
        role_type: 'SELLER',
        supervisor_user_id: null,
        base_salary: 270000,
        fixed_gratification: 12000,
        user: {
          id: 7,
          username: 'agent',
          nombre: 'Ana',
          apellido: 'Pérez',
          run: '11111111-1',
        },
        supervisor: null,
      },
    ]);
    prisma.commission_package.findMany.mockResolvedValue([
      {
        id: 1,
        origin_year: 2026,
        origin_month: 6,
        payment_year: 2026,
        payment_month: 7,
        status: 'APPROVED',
        employee_count: 1,
        sales_count: 2,
        total_points: '22.50',
        commissionable_points: '22.50',
        point_bonus_total: 50000,
        sales_commission_total: 70000,
        commercial_variable_total: 120000,
        calculated_at: new Date('2026-06-28T00:00:00Z'),
        approved_at: new Date('2026-06-28T00:00:00Z'),
        annulled_at: null,
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
        snapshot: {
          preview: {
            employees: [
              {
                user_id: 7,
                employee_profile_id: 11,
                username: 'agent',
                full_name: 'Ana Pérez',
                run: '11111111-1',
                point_bonus: 50000,
                sales_commission: 70000,
                quality_bonus: 80000,
              },
            ],
          },
        },
      },
    ]);
    prisma.holiday_calendar.findMany.mockResolvedValue([
      {
        id: 1,
        date: new Date('2026-07-20T00:00:00Z'),
        year: 2026,
        name: 'Feriado lunes',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
    ]);

    prisma.employee_salary_history.findMany.mockResolvedValue([
      {
        id: 1,
        employee_profile_id: 11,
        effective_from: new Date('2026-01-01'),
        base_salary: 270000,
        fixed_gratification: 12000,
        notes: null,
        created_at: new Date('2026-01-01'),
      },
    ]);

    // El paquete tiene origen junio 2026: 22 días laborales; 4 domingos pagables.
    // semana_corrida = round((50000+70000+80000) / 22 * 4) = 36364; bruto = 270000+12000+50000+70000+80000+36364 = 518364
    const result = await service.previewMonthlyPayroll(2026, 7);

    expect(result).toEqual(
      expect.objectContaining({
        year: 2026,
        month: 7,
        labor_days_count: 22,
        payable_non_working_days_count: 5,
        totals: expect.objectContaining({
          base_salary: 270000,
          fixed_gratification: 12000,
          point_bonus: 50000,
          sales_commission: 70000,
          quality_bonus: 80000,
          weekly_rest: 36364,
          taxable_gross: 518364,
          legal_discounts: 0,
          net_payable_estimate: 518364,
        }),
      }),
    );
    expect(result.policy).toEqual({
      commission_delay_months: 1,
      quality_bonus: 'COMMISSION_PACKAGE_MANUAL',
      vacation_bonus: 'MANUAL_PENDING',
      legal_discounts: 'MANUAL_PENDING',
    });
    expect(result.employees[0]).toEqual(
      expect.objectContaining({
        user_id: 7,
        full_name: 'Ana Pérez',
        base_salary: 270000,
        fixed_gratification: 12000,
        point_bonus: 50000,
        sales_commission: 70000,
        quality_bonus: 80000,
        weekly_rest: 36364,
        taxable_gross: 518364,
        package_ids: [1],
      }),
    );
    expect(prisma.commission_package.findMany).toHaveBeenCalledWith({
      where: {
        payment_year: 2026,
        payment_month: 7,
        status: { in: ['CALCULATED', 'APPROVED', 'PACKAGED'] },
      },
      orderBy: [{ origin_year: 'asc' }, { origin_month: 'asc' }],
    });
  });

  it('genera borrador persistido de liquidación mensual desde el preview', async () => {
    prisma.payroll_run.findUnique.mockResolvedValue(null);
    prisma.payroll_run.findFirst.mockResolvedValue(null);
    prisma.commission_package.findFirst.mockResolvedValue({
      id: 1,
      origin_year: 2026,
      origin_month: 6,
    });
    prisma.employee_profile.findMany.mockResolvedValue([
      {
        id: 11,
        user_id: 7,
        status: 'ACTIVE',
        role_type: 'SELLER',
        supervisor_user_id: null,
        base_salary: 270000,
        fixed_gratification: 12000,
        user: {
          id: 7,
          username: 'agent',
          nombre: 'Ana',
          apellido: 'Pérez',
          run: '11111111-1',
        },
        supervisor: null,
      },
    ]);
    prisma.commission_package.findMany.mockResolvedValue([
      {
        id: 1,
        origin_year: 2026,
        origin_month: 6,
        payment_year: 2026,
        payment_month: 7,
        status: 'APPROVED',
        employee_count: 1,
        sales_count: 2,
        total_points: '22.50',
        commissionable_points: '22.50',
        point_bonus_total: 50000,
        sales_commission_total: 70000,
        commercial_variable_total: 120000,
        calculated_at: new Date('2026-06-28T00:00:00Z'),
        approved_at: new Date('2026-06-28T00:00:00Z'),
        annulled_at: null,
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
        snapshot: {
          preview: {
            employees: [
              {
                user_id: 7,
                employee_profile_id: 11,
                username: 'agent',
                full_name: 'Ana Pérez',
                run: '11111111-1',
                point_bonus: 50000,
                sales_commission: 70000,
                quality_bonus: 80000,
              },
            ],
          },
        },
      },
    ]);
    prisma.holiday_calendar.findMany.mockResolvedValue([
      {
        id: 1,
        date: new Date('2026-07-20T00:00:00Z'),
        year: 2026,
        name: 'Feriado lunes',
        type: 'PUBLIC',
        paid: true,
        active: true,
        source_label: 'test',
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
    ]);
    prisma.payroll_run.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) => {
        const employeeResults = data.employee_results as {
          create: Array<{
            components: { create: Array<Record<string, unknown>> };
          }>;
        };
        return Promise.resolve({
          id: 3,
          year: data.year,
          month: data.month,
          status: data.status,
          employee_count: data.employee_count,
          package_count: data.package_count,
          labor_days_count: data.labor_days_count,
          payable_non_working_days_count: data.payable_non_working_days_count,
          base_salary_total: data.base_salary_total,
          fixed_gratification_total: data.fixed_gratification_total,
          point_bonus_total: data.point_bonus_total,
          sales_commission_total: data.sales_commission_total,
          weekly_rest_total: data.weekly_rest_total,
          quality_bonus_total: data.quality_bonus_total,
          vacation_bonus_total: data.vacation_bonus_total,
          taxable_gross_total: data.taxable_gross_total,
          legal_discounts_total: data.legal_discounts_total,
          net_payable_total: data.net_payable_total,
          package_ids: data.package_ids,
          calculated_at: data.calculated_at,
          approved_at: null,
          paid_at: null,
          annulled_at: null,
          created_at: new Date('2026-06-28T00:00:00Z'),
          updated_at: new Date('2026-06-28T00:00:00Z'),
          employee_results: [
            {
              id: 30,
              ...employeeResults.create[0],
              components: employeeResults.create[0].components.create.map(
                (component, index: number) => ({ id: index + 1, ...component }),
              ),
            },
          ],
        });
      },
    );

    prisma.employee_salary_history.findMany.mockResolvedValue([
      {
        id: 1,
        employee_profile_id: 11,
        effective_from: new Date('2026-01-01'),
        base_salary: 270000,
        fixed_gratification: 12000,
        notes: null,
        created_at: new Date('2026-01-01'),
      },
    ]);

    // Paquete origen junio 2026: semana_corrida = round((50000+70000+80000) / 22 * 4) = 36364; bruto = 270000+12000+50000+70000+80000+36364 = 518364
    const result = await service.generatePayrollRun(2026, 7);

    expect(result).toEqual(
      expect.objectContaining({
        id: 3,
        year: 2026,
        month: 7,
        status: 'DRAFT',
        employee_count: 1,
        package_count: 1,
        net_payable_total: 518364,
      }),
    );
    expect(result.employee_results[0]).toEqual(
      expect.objectContaining({
        user_id: 7,
        taxable_gross: 518364,
        net_payable_estimate: 518364,
        package_ids: [1],
      }),
    );
    expect(result.employee_results[0].components).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'BASE_SALARY', amount: 270000 }),
        expect.objectContaining({ type: 'WEEKLY_REST', amount: 36364 }),
        expect.objectContaining({
          type: 'QUALITY_BONUS',
          amount: 80000,
          editable: false,
          source: 'commission_package',
        }),
      ]),
    );
    expect(prisma.payroll_run.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          year: 2026,
          month: 7,
          status: 'DRAFT',
          employee_results: {
            create: [
              expect.objectContaining({
                user_id: 7,
                components: {
                  create: expect.arrayContaining([
                    expect.objectContaining({ type: 'LEGAL_DISCOUNT' }),
                  ]),
                },
              }),
            ],
          },
        }),
        include: expect.any(Object),
      }),
    );
  });

  it('rechaza recalcular liquidación aprobada', async () => {
    prisma.payroll_run.findUnique.mockResolvedValue({
      id: 3,
      status: 'APPROVED',
    });
    prisma.payroll_run.findFirst.mockResolvedValue(null);

    await expect(service.generatePayrollRun(2026, 8)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.payroll_run.create).not.toHaveBeenCalled();
    expect(prisma.payroll_run.update).not.toHaveBeenCalled();
  });

  it('rechaza generar liquidación si el periodo anterior no existe o está anulado', async () => {
    prisma.payroll_run.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    prisma.payroll_run.findFirst.mockResolvedValue({
      id: 1,
      year: 2026,
      month: 6,
    });

    await expect(service.generatePayrollRun(2026, 8)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.commission_package.findFirst).not.toHaveBeenCalled();
    expect(prisma.payroll_run.create).not.toHaveBeenCalled();

    jest.clearAllMocks();
    prisma.payroll_run.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 2, status: 'ANNULLED' });
    prisma.payroll_run.findFirst.mockResolvedValue({
      id: 1,
      year: 2026,
      month: 6,
    });

    await expect(service.generatePayrollRun(2026, 8)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.commission_package.findFirst).not.toHaveBeenCalled();
    expect(prisma.payroll_run.create).not.toHaveBeenCalled();
  });

  it('rechaza generar liquidación sin paquete N-1 pagable', async () => {
    prisma.payroll_run.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    prisma.payroll_run.findFirst.mockResolvedValue(null);
    prisma.commission_package.findFirst.mockResolvedValue(null);

    await expect(service.generatePayrollRun(2026, 8)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.commission_package.findFirst).toHaveBeenCalledWith({
      where: {
        payment_year: 2026,
        payment_month: 8,
        status: { not: 'ANNULLED' },
      },
      select: { id: true, origin_year: true, origin_month: true },
    });
    expect(prisma.payroll_run.create).not.toHaveBeenCalled();
  });

  it('evalúa reglas de lifecycle de liquidaciones mensuales', () => {
    expect(
      PayrollRunLifecycle.canGenerateDraft({
        existingStatus: null,
        hasAnyRun: false,
        previousRunStatus: null,
        hasCommissionPackage: true,
      }),
    ).toBe(true);
    expect(
      PayrollRunLifecycle.getGenerateDraftBlockReason({
        existingStatus: null,
        hasAnyRun: true,
        previousRunStatus: null,
        hasCommissionPackage: true,
      }),
    ).toBe('PREVIOUS_PERIOD_MISSING');
    expect(
      PayrollRunLifecycle.getGenerateDraftBlockReason({
        existingStatus: null,
        hasAnyRun: true,
        previousRunStatus: 'ANNULLED',
        hasCommissionPackage: true,
      }),
    ).toBe('PREVIOUS_PERIOD_MISSING');
    expect(
      PayrollRunLifecycle.getGenerateDraftBlockReason({
        existingStatus: 'APPROVED',
        hasAnyRun: false,
        previousRunStatus: null,
        hasCommissionPackage: true,
      }),
    ).toBe('EXISTING_RUN_LOCKED');
    expect(
      PayrollRunLifecycle.getGenerateDraftBlockReason({
        existingStatus: null,
        hasAnyRun: false,
        previousRunStatus: null,
        hasCommissionPackage: false,
      }),
    ).toBe('COMMISSION_PACKAGE_MISSING');

    expect(PayrollRunLifecycle.canRegenerate('DRAFT')).toBe(true);
    expect(PayrollRunLifecycle.canRegenerate('APPROVED')).toBe(false);
    expect(PayrollRunLifecycle.canRegenerate('PAID')).toBe(false);
    expect(PayrollRunLifecycle.canApprove('DRAFT')).toBe(true);
    expect(PayrollRunLifecycle.canApprove('CALCULATED')).toBe(true);
    expect(PayrollRunLifecycle.canApprove('APPROVED')).toBe(false);
    expect(
      PayrollRunLifecycle.canApprove('DRAFT', {
        pendingCommissionPackageCount: 1,
      }),
    ).toBe(false);
    expect(PayrollRunLifecycle.canAnnul('APPROVED')).toBe(true);
    expect(PayrollRunLifecycle.canAnnul('PAID')).toBe(false);
  });

  it('evalúa secuencia mensual y elegibilidad de paquete N-1', () => {
    expect(resolvePreviousPayrollPeriod({ year: 2026, month: 8 })).toEqual({
      year: 2026,
      month: 7,
    });
    expect(resolvePreviousPayrollPeriod({ year: 2026, month: 1 })).toEqual({
      year: 2025,
      month: 12,
    });

    expect(
      PayrollSequencePolicy.canGenerateAfterPreviousPeriod({
        hasAnyRun: false,
        previousRunStatus: null,
      }),
    ).toBe(true);
    expect(
      PayrollSequencePolicy.canGenerateAfterPreviousPeriod({
        hasAnyRun: true,
        previousRunStatus: null,
      }),
    ).toBe(false);
    expect(
      PayrollSequencePolicy.canGenerateAfterPreviousPeriod({
        hasAnyRun: true,
        previousRunStatus: 'ANNULLED',
      }),
    ).toBe(false);
    expect(
      PayrollSequencePolicy.canGenerateAfterPreviousPeriod({
        hasAnyRun: true,
        previousRunStatus: 'DRAFT',
      }),
    ).toBe(true);

    expect(PayrollCommissionEligibility.hasPayablePackage({ id: 1 })).toBe(
      true,
    );
    expect(PayrollCommissionEligibility.hasPayablePackage(null)).toBe(false);
  });

  it('actualiza componente editable y recalcula colaborador y corrida', async () => {
    prisma.payroll_component.findUnique.mockResolvedValue({
      id: 501,
      payroll_employee_result_id: 30,
      editable: true,
      payroll_employee_result: {
        id: 30,
        payroll_run_id: 3,
        payroll_run: { id: 3, status: 'DRAFT' },
        components: [],
      },
    });
    prisma.payroll_component.update.mockResolvedValue({});
    prisma.payroll_employee_result.findUnique.mockResolvedValue({
      id: 30,
      components: [
        { type: 'BASE_SALARY', amount: 270000 },
        { type: 'FIXED_GRATIFICATION', amount: 12000 },
        { type: 'POINT_BONUS', amount: 50000 },
        { type: 'SALES_COMMISSION', amount: 70000 },
        { type: 'WEEKLY_REST', amount: 36000 },
        { type: 'QUALITY_BONUS', amount: 80000 },
        { type: 'VACATION_BONUS', amount: 0 },
        { type: 'LEGAL_DISCOUNT', amount: 0 },
      ],
    });
    prisma.payroll_employee_result.update.mockResolvedValue({});
    prisma.payroll_employee_result.findMany.mockResolvedValue([
      {
        base_salary: 270000,
        fixed_gratification: 12000,
        point_bonus: 50000,
        sales_commission: 70000,
        weekly_rest: 36000,
        quality_bonus: 80000,
        vacation_bonus: 0,
        taxable_gross: 518000,
        legal_discounts: 0,
        net_payable_estimate: 518000,
      },
    ]);
    prisma.payroll_run.update.mockResolvedValue({
      id: 3,
      year: 2026,
      month: 8,
      status: 'DRAFT',
      employee_count: 1,
      package_count: 1,
      labor_days_count: 20,
      payable_non_working_days_count: 6,
      base_salary_total: 270000,
      fixed_gratification_total: 12000,
      point_bonus_total: 50000,
      sales_commission_total: 70000,
      weekly_rest_total: 36000,
      quality_bonus_total: 80000,
      vacation_bonus_total: 0,
      taxable_gross_total: 518000,
      legal_discounts_total: 0,
      net_payable_total: 518000,
      package_ids: [1],
      calculated_at: new Date('2026-06-28T00:00:00Z'),
      approved_at: null,
      paid_at: null,
      annulled_at: null,
      created_at: new Date('2026-06-28T00:00:00Z'),
      updated_at: new Date('2026-06-28T00:00:00Z'),
      employee_results: [],
    });

    const result = await service.updatePayrollComponent(501, 80000);

    expect(result.net_payable_total).toBe(518000);
    expect(prisma.payroll_component.update).toHaveBeenCalledWith({
      where: { id: 501 },
      data: { amount: 80000, source: 'manual' },
    });
    expect(prisma.payroll_employee_result.update).toHaveBeenCalledWith({
      where: { id: 30 },
      data: expect.objectContaining({
        quality_bonus: 80000,
        taxable_gross: 518000,
        net_payable_estimate: 518000,
      }),
    });
  });

  it('rechaza editar componente no editable o liquidación no borrador', async () => {
    prisma.payroll_component.findUnique.mockResolvedValueOnce({
      id: 500,
      editable: false,
      payroll_employee_result: {
        payroll_run: { status: 'DRAFT' },
      },
    });

    await expect(
      service.updatePayrollComponent(500, 1000),
    ).rejects.toBeInstanceOf(ConflictException);

    prisma.payroll_component.findUnique.mockResolvedValueOnce({
      id: 501,
      editable: true,
      payroll_employee_result: {
        payroll_run: { status: 'APPROVED' },
      },
    });

    await expect(
      service.updatePayrollComponent(501, 1000),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('aprueba liquidación en borrador y rechaza anular pagada', async () => {
    prisma.commission_package.findMany.mockResolvedValue([]);
    prisma.payroll_run.findUnique.mockResolvedValueOnce({
      id: 3,
      status: 'DRAFT',
    });
    prisma.payroll_run.update.mockResolvedValueOnce({
      id: 3,
      year: 2026,
      month: 8,
      status: 'APPROVED',
      employee_count: 0,
      package_count: 0,
      labor_days_count: 0,
      payable_non_working_days_count: 0,
      base_salary_total: 0,
      fixed_gratification_total: 0,
      point_bonus_total: 0,
      sales_commission_total: 0,
      weekly_rest_total: 0,
      quality_bonus_total: 0,
      vacation_bonus_total: 0,
      taxable_gross_total: 0,
      legal_discounts_total: 0,
      net_payable_total: 0,
      package_ids: [],
      calculated_at: new Date('2026-06-28T00:00:00Z'),
      approved_at: new Date('2026-06-28T00:00:00Z'),
      paid_at: null,
      annulled_at: null,
      created_at: new Date('2026-06-28T00:00:00Z'),
      updated_at: new Date('2026-06-28T00:00:00Z'),
      employee_results: [],
    });

    const approved = await service.approvePayrollRun(3);

    expect(approved.status).toBe('APPROVED');
    expect(prisma.payroll_run.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 3 },
        data: expect.objectContaining({ status: 'APPROVED' }),
      }),
    );

    prisma.payroll_run.findUnique.mockResolvedValueOnce({
      id: 4,
      status: 'PAID',
    });

    await expect(service.annulPayrollRun(4)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('calcula y aplica bono vacaciones excluyendo sábado, domingo y feriado', async () => {
    prisma.payroll_run.findUnique.mockResolvedValue({
      id: 3,
      year: 2026,
      month: 8,
      status: 'DRAFT',
    });
    prisma.payroll_employee_result.findUnique
      .mockResolvedValueOnce({
        id: 30,
        payroll_run_id: 3,
        user_id: 7,
        employee_profile_id: 11,
        components: [{ id: 701, type: 'VACATION_BONUS' }],
      })
      .mockResolvedValueOnce({
        id: 30,
        components: [
          { type: 'BASE_SALARY', amount: 270000 },
          { type: 'FIXED_GRATIFICATION', amount: 12000 },
          { type: 'POINT_BONUS', amount: 50000 },
          { type: 'SALES_COMMISSION', amount: 70000 },
          { type: 'WEEKLY_REST', amount: 36000 },
          { type: 'QUALITY_BONUS', amount: 0 },
          { type: 'VACATION_BONUS', amount: 12000 },
          { type: 'LEGAL_DISCOUNT', amount: 0 },
        ],
      });
    prisma.vacation_period.findMany.mockResolvedValue([
      {
        id: 1,
        user_id: 7,
        employee_profile_id: 11,
        start_date: new Date('2026-08-17T00:00:00Z'),
        end_date: new Date('2026-08-21T00:00:00Z'),
        status: 'ACTIVE',
        notes: null,
        created_at: new Date('2026-06-28T00:00:00Z'),
        updated_at: new Date('2026-06-28T00:00:00Z'),
      },
    ]);
    prisma.holiday_calendar.findMany.mockResolvedValue([
      { date: new Date('2026-08-17T00:00:00Z') },
    ]);
    prisma.commission_package.findMany.mockResolvedValue([
      {
        id: 10,
        payment_year: 2026,
        payment_month: 7,
        snapshot: {
          preview: {
            employees: [
              {
                user_id: 7,
                employee_profile_id: 11,
                username: 'agent',
                full_name: 'Ana Pérez',
                point_bonus: 50000,
                sales_commission: 70000,
              },
            ],
          },
        },
      },
      {
        id: 9,
        payment_year: 2026,
        payment_month: 6,
        snapshot: {
          preview: {
            employees: [
              {
                user_id: 7,
                employee_profile_id: 11,
                username: 'agent',
                full_name: 'Ana Pérez',
                point_bonus: 40000,
                sales_commission: 80000,
              },
            ],
          },
        },
      },
      {
        id: 8,
        payment_year: 2026,
        payment_month: 5,
        snapshot: {
          preview: {
            employees: [
              {
                user_id: 7,
                employee_profile_id: 11,
                username: 'agent',
                full_name: 'Ana Pérez',
                point_bonus: 60000,
                sales_commission: 90000,
              },
            ],
          },
        },
      },
    ]);
    prisma.payroll_component.update.mockResolvedValue({});
    prisma.payroll_employee_result.update.mockResolvedValue({});
    prisma.payroll_employee_result.findMany.mockResolvedValue([
      {
        base_salary: 270000,
        fixed_gratification: 12000,
        point_bonus: 50000,
        sales_commission: 70000,
        weekly_rest: 36000,
        quality_bonus: 0,
        vacation_bonus: 17333,
        taxable_gross: 455333,
        legal_discounts: 0,
        net_payable_estimate: 455333,
      },
    ]);
    prisma.payroll_run.update.mockResolvedValue({
      id: 3,
      year: 2026,
      month: 8,
      status: 'DRAFT',
      employee_count: 1,
      package_count: 1,
      labor_days_count: 20,
      payable_non_working_days_count: 6,
      base_salary_total: 270000,
      fixed_gratification_total: 12000,
      point_bonus_total: 50000,
      sales_commission_total: 70000,
      weekly_rest_total: 36000,
      quality_bonus_total: 0,
      vacation_bonus_total: 17333,
      taxable_gross_total: 455333,
      legal_discounts_total: 0,
      net_payable_total: 455333,
      package_ids: [1],
      calculated_at: new Date('2026-06-28T00:00:00Z'),
      approved_at: null,
      paid_at: null,
      annulled_at: null,
      created_at: new Date('2026-06-28T00:00:00Z'),
      updated_at: new Date('2026-06-28T00:00:00Z'),
      employee_results: [],
    });

    const result = await service.applyVacationBonus(3, {
      payroll_employee_result_id: 30,
    });

    expect(result.vacation_bonus_total).toBe(17333);
    expect(prisma.payroll_component.update).toHaveBeenCalledWith({
      where: { id: 701 },
      data: expect.objectContaining({
        amount: 17333,
        source: 'calculated',
        metadata: expect.objectContaining({
          vacation_business_days: 4,
          base_amounts: [120000, 120000, 150000],
        }),
      }),
    });
  });

  it('calcula descuentos legales por AFP, salud y cesantía', async () => {
    prisma.payroll_run.findUnique.mockResolvedValue({
      id: 4,
      year: 2026,
      month: 8,
      status: 'DRAFT',
    });
    prisma.payroll_employee_result.findUnique
      .mockResolvedValueOnce({
        id: 40,
        payroll_run_id: 4,
        employee_profile_id: 11,
        taxable_gross: 500000,
        components: [{ id: 801, type: 'LEGAL_DISCOUNT', amount: 0 }],
      })
      .mockResolvedValueOnce({
        id: 40,
        components: [
          { type: 'BASE_SALARY', amount: 300000 },
          { type: 'FIXED_GRATIFICATION', amount: 20000 },
          { type: 'POINT_BONUS', amount: 60000 },
          { type: 'SALES_COMMISSION', amount: 70000 },
          { type: 'WEEKLY_REST', amount: 50000 },
          { type: 'QUALITY_BONUS', amount: 0 },
          { type: 'VACATION_BONUS', amount: 0 },
          { type: 'LEGAL_DISCOUNT', amount: 91450 },
        ],
      });
    prisma.employee_profile.findUnique.mockResolvedValue({
      id: 11,
      pension_provider: 'AFP Uno',
      health_provider: 'Fonasa',
      unemployment_insurance: 'AFC',
      contract_type: 'INDEFINITE',
    });
    prisma.legal_deduction_rule.findMany.mockResolvedValue([
      {
        id: 1,
        type: 'AFP',
        provider_name: 'AFP Uno',
        label: 'Comisión AFP Uno',
        percentage: 0.69,
        fixed_amount: 0,
        taxable_base: 'TAXABLE_GROSS',
        effective_from: new Date('2026-01-01T00:00:00Z'),
        effective_to: null,
        active: true,
        created_at: new Date('2026-01-01T00:00:00Z'),
        updated_at: new Date('2026-01-01T00:00:00Z'),
      },
      {
        id: 2,
        type: 'HEALTH',
        provider_name: 'Fonasa',
        label: 'Salud 7%',
        percentage: 7,
        fixed_amount: 0,
        taxable_base: 'TAXABLE_GROSS',
        effective_from: new Date('2026-01-01T00:00:00Z'),
        effective_to: null,
        active: true,
        created_at: new Date('2026-01-01T00:00:00Z'),
        updated_at: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    prisma.payroll_component.update.mockResolvedValue({});
    prisma.payroll_employee_result.update.mockResolvedValue({});
    prisma.payroll_employee_result.findMany.mockResolvedValue([
      {
        base_salary: 300000,
        fixed_gratification: 20000,
        point_bonus: 60000,
        sales_commission: 70000,
        weekly_rest: 50000,
        quality_bonus: 0,
        vacation_bonus: 0,
        taxable_gross: 500000,
        legal_discounts: 91450,
        net_payable_estimate: 408550,
      },
    ]);
    prisma.payroll_run.update.mockResolvedValue({
      id: 4,
      year: 2026,
      month: 8,
      status: 'DRAFT',
      employee_count: 1,
      package_count: 1,
      labor_days_count: 20,
      payable_non_working_days_count: 6,
      base_salary_total: 300000,
      fixed_gratification_total: 20000,
      point_bonus_total: 60000,
      sales_commission_total: 70000,
      weekly_rest_total: 50000,
      quality_bonus_total: 0,
      vacation_bonus_total: 0,
      taxable_gross_total: 500000,
      legal_discounts_total: 91450,
      net_payable_total: 408550,
      package_ids: [1],
      calculated_at: new Date('2026-06-28T00:00:00Z'),
      approved_at: null,
      paid_at: null,
      annulled_at: null,
      created_at: new Date('2026-06-28T00:00:00Z'),
      updated_at: new Date('2026-06-28T00:00:00Z'),
      employee_results: [],
    });

    const result = await service.applyLegalDeductions(4, {
      payroll_employee_result_id: 40,
    });

    expect(result.legal_discounts_total).toBe(91450);
    expect(prisma.payroll_component.update).toHaveBeenCalledWith({
      where: { id: 801 },
      data: expect.objectContaining({
        amount: 91450,
        source: 'calculated',
        metadata: expect.objectContaining({
          taxable_gross: 500000,
          pending: ['SECOND_CATEGORY_TAX'],
        }),
      }),
    });
  });
});
