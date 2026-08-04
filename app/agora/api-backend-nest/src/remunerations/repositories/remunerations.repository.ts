import { Injectable } from '@nestjs/common';
import { Prisma, commission_package_status } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export const employeeInclude = {
  user: {
    select: {
      id: true,
      username: true,
      nombre: true,
      apellido: true,
      run: true,
      email: true,
      telefono: true,
      cancelado: true,
    },
  },
  supervisor: {
    select: {
      id: true,
      username: true,
      nombre: true,
      apellido: true,
      run: true,
    },
  },
} satisfies Prisma.employee_profileInclude;

export const payrollRunInclude = {
  employee_results: {
    include: {
      components: {
        orderBy: { id: 'asc' },
      },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.payroll_runInclude;

export type EmployeeProfile = Prisma.employee_profileGetPayload<{
  include: typeof employeeInclude;
}>;

export type PayrollRunWithDetails = Prisma.payroll_runGetPayload<{
  include: typeof payrollRunInclude;
}>;

export type VacationPeriodRow = {
  id: number;
  employee_profile_id: number;
  user_id: number;
  start_date: Date;
  end_date: Date;
  status: 'ACTIVE' | 'ANNULLED';
  notes: string | null;
  created_at: Date;
  updated_at: Date;
};

export type VacationPeriodDelegate = {
  findMany: (args: unknown) => Promise<VacationPeriodRow[]>;
  findUnique: (args: unknown) => Promise<VacationPeriodRow | null>;
  create: (args: unknown) => Promise<VacationPeriodRow>;
  update: (args: unknown) => Promise<VacationPeriodRow>;
};

export type LegalDeductionRuleRow = {
  id: number;
  type: 'AFP' | 'HEALTH' | 'UNEMPLOYMENT' | 'OTHER';
  provider_name: string;
  label: string;
  percentage: Prisma.Decimal | number | string;
  fixed_amount: number;
  taxable_base: string;
  effective_from: Date;
  effective_to: Date | null;
  active: boolean;
  created_at: Date;
  updated_at: Date;
};

export type LegalDeductionRuleDelegate = {
  findMany: (args?: unknown) => Promise<LegalDeductionRuleRow[]>;
  findUnique: (args: unknown) => Promise<LegalDeductionRuleRow | null>;
  create: (args: unknown) => Promise<LegalDeductionRuleRow>;
  update: (args: unknown) => Promise<LegalDeductionRuleRow>;
  delete: (args: unknown) => Promise<LegalDeductionRuleRow>;
};

type Client = PrismaService | Prisma.TransactionClient;

@Injectable()
export class RemunerationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: { isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<T> {
    return options
      ? this.prisma.$transaction(fn, options)
      : this.prisma.$transaction(fn);
  }

  private vacationPeriodDelegate(client: unknown): VacationPeriodDelegate {
    return (client as { vacation_period: VacationPeriodDelegate })
      .vacation_period;
  }

  private legalDeductionRuleDelegate(
    client: unknown,
  ): LegalDeductionRuleDelegate {
    return (client as { legal_deduction_rule: LegalDeductionRuleDelegate })
      .legal_deduction_rule;
  }

  // ── employee_profile ─────────────────────────────────────────────────────

  findAllEmployeeProfiles() {
    return this.prisma.employee_profile.findMany({
      include: employeeInclude,
      orderBy: [{ status: 'asc' }, { id: 'asc' }],
    });
  }

  findActiveEmployeeProfiles() {
    return this.prisma.employee_profile.findMany({
      where: { status: 'ACTIVE' },
      include: employeeInclude,
      orderBy: [{ role_type: 'asc' }, { id: 'asc' }],
    });
  }

  upsertEmployeeProfile(
    userId: number,
    data: Prisma.employee_profileUncheckedCreateInput,
  ) {
    return this.prisma.employee_profile.upsert({
      where: { user_id: userId },
      create: data,
      update: data,
      include: employeeInclude,
    });
  }

  findEmployeeProfileId(userId: number, client: Client = this.prisma) {
    return client.employee_profile.findUnique({
      where: { user_id: userId },
      select: { id: true },
    });
  }

  findEmployeeProfileIdAndUserId(userId: number) {
    return this.prisma.employee_profile.findUnique({
      where: { user_id: userId },
      select: { id: true, user_id: true },
    });
  }

  deleteEmployeeProfile(userId: number) {
    return this.prisma.employee_profile.delete({ where: { user_id: userId } });
  }

  findEmployeeProfileById(id: number, client: Client = this.prisma) {
    return client.employee_profile.findUnique({ where: { id } });
  }

  // ── employee_salary_history ──────────────────────────────────────────────

  findSalaryHistoryByProfile(profileId: number) {
    return this.prisma.employee_salary_history.findMany({
      where: { employee_profile_id: profileId },
      orderBy: { effective_from: 'desc' },
    });
  }

  createSalaryHistoryEntry(
    data: Prisma.employee_salary_historyUncheckedCreateInput,
    client: Client = this.prisma,
  ) {
    return client.employee_salary_history.create({ data });
  }

  findSalaryHistoryEntry(id: number, client: Client = this.prisma) {
    return client.employee_salary_history.findUnique({
      where: { id },
      select: { id: true, employee_profile_id: true },
    });
  }

  countSalaryHistoryByProfile(profileId: number, client: Client = this.prisma) {
    return client.employee_salary_history.count({
      where: { employee_profile_id: profileId },
    });
  }

  deleteSalaryHistoryEntry(id: number, client: Client = this.prisma) {
    return client.employee_salary_history.delete({ where: { id } });
  }

  findLatestSalaryHistory(profileId: number, client: Client = this.prisma) {
    return client.employee_salary_history.findFirst({
      where: { employee_profile_id: profileId },
      orderBy: { effective_from: 'desc' },
    });
  }

  updateEmployeeProfileSalary(
    profileId: number,
    data: { base_salary: number; fixed_gratification: number },
    client: Client = this.prisma,
  ) {
    return client.employee_profile.update({ where: { id: profileId }, data });
  }

  findSalaryHistoryEffectiveBefore(periodStart: Date) {
    return this.prisma.employee_salary_history.findMany({
      where: { effective_from: { lte: periodStart } },
      orderBy: { effective_from: 'desc' },
    });
  }

  // ── employee_previsiones_history ─────────────────────────────────────────

  findPrevisionesHistoryByProfile(profileId: number) {
    return this.prisma.employee_previsiones_history.findMany({
      where: { employee_profile_id: profileId },
      orderBy: { effective_from: 'desc' },
    });
  }

  createPrevisionesHistoryEntry(
    data: Prisma.employee_previsiones_historyUncheckedCreateInput,
    client: Client = this.prisma,
  ) {
    return client.employee_previsiones_history.create({ data });
  }

  findPrevisionesHistoryEntry(id: number, client: Client = this.prisma) {
    return client.employee_previsiones_history.findUnique({
      where: { id },
      select: { id: true, employee_profile_id: true },
    });
  }

  countPrevisionesHistoryByProfile(
    profileId: number,
    client: Client = this.prisma,
  ) {
    return client.employee_previsiones_history.count({
      where: { employee_profile_id: profileId },
    });
  }

  deletePrevisionesHistoryEntry(id: number, client: Client = this.prisma) {
    return client.employee_previsiones_history.delete({ where: { id } });
  }

  findLatestPrevisionesHistory(
    profileId: number,
    client: Client = this.prisma,
  ) {
    return client.employee_previsiones_history.findFirst({
      where: { employee_profile_id: profileId },
      orderBy: { effective_from: 'desc' },
    });
  }

  updateEmployeeProfilePrevisiones(
    profileId: number,
    data: {
      health_provider: string | null;
      pension_provider: string | null;
      compensation_fund: string | null;
      unemployment_insurance: string | null;
      mutual_provider: string | null;
    },
    client: Client = this.prisma,
  ) {
    return client.employee_profile.update({ where: { id: profileId }, data });
  }

  // ── employee_vacation_legal_period / employee_vacation_request ──────────

  findVacationLegalPeriodsByProfile(profileId: number) {
    return this.prisma.employee_vacation_legal_period.findMany({
      where: { employee_profile_id: profileId },
      include: {
        requests: { orderBy: { start_date: 'asc' } },
      },
      orderBy: { period_start: 'desc' },
    });
  }

  createVacationLegalPeriod(
    data: Prisma.employee_vacation_legal_periodUncheckedCreateInput,
  ) {
    return this.prisma.employee_vacation_legal_period.create({
      data,
      include: { requests: true },
    });
  }

  findVacationLegalPeriodForDelete(id: number) {
    return this.prisma.employee_vacation_legal_period.findUnique({
      where: { id },
      select: {
        id: true,
        _count: { select: { requests: { where: { status: 'ACTIVE' } } } },
      },
    });
  }

  deleteVacationLegalPeriod(id: number) {
    return this.prisma.employee_vacation_legal_period.delete({
      where: { id },
    });
  }

  findVacationLegalPeriodWithActiveRequests(
    id: number,
    client: Client = this.prisma,
  ) {
    return client.employee_vacation_legal_period.findUnique({
      where: { id },
      include: { requests: { where: { status: 'ACTIVE' } } },
    });
  }

  findVacationLegalPeriodOrThrowWithRequests(
    id: number,
    client: Client = this.prisma,
  ) {
    return client.employee_vacation_legal_period.findUniqueOrThrow({
      where: { id },
      include: { requests: { orderBy: { start_date: 'asc' } } },
    });
  }

  createVacationRequest(
    data: Prisma.employee_vacation_requestUncheckedCreateInput,
    client: Client = this.prisma,
  ) {
    return client.employee_vacation_request.create({ data });
  }

  findVacationRequest(id: number) {
    return this.prisma.employee_vacation_request.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
  }

  updateVacationRequestStatus(id: number, status: 'ANNULLED') {
    return this.prisma.employee_vacation_request.update({
      where: { id },
      data: { status },
    });
  }

  // ── holiday_calendar ─────────────────────────────────────────────────────

  findHolidaysByYearsPaidActive(years: number[]) {
    return this.prisma.holiday_calendar.findMany({
      where: {
        year: { in: years },
        paid: true,
        active: true,
      },
      select: { date: true },
    });
  }

  findHolidaysByYear(year: number) {
    return this.prisma.holiday_calendar.findMany({
      where: { year },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
  }

  countHolidaysByYear(year: number) {
    return this.prisma.holiday_calendar.count({ where: { year } });
  }

  replaceHolidaysForYear(
    year: number,
    rows: Prisma.holiday_calendarCreateManyInput[],
  ) {
    return this.prisma.$transaction([
      this.prisma.holiday_calendar.deleteMany({ where: { year } }),
      this.prisma.holiday_calendar.createMany({ data: rows }),
    ]);
  }

  findHolidaysForCalendarSummary(monthStart: Date, nextMonthStart: Date) {
    return this.prisma.holiday_calendar.findMany({
      where: {
        active: true,
        paid: true,
        date: {
          gte: monthStart,
          lt: nextMonthStart,
        },
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
  }

  findHolidayDatesBetween(
    start: Date,
    end: Date,
    client: Client = this.prisma,
  ) {
    return client.holiday_calendar.findMany({
      where: {
        active: true,
        paid: true,
        date: {
          gte: start,
          lt: end,
        },
      },
      select: { date: true },
    });
  }

  // ── commission_point_tier ────────────────────────────────────────────────

  findAllPointTiers() {
    return this.prisma.commission_point_tier.findMany({
      orderBy: [{ active: 'desc' }, { min_points: 'asc' }, { id: 'asc' }],
    });
  }

  createPointTier(data: Prisma.commission_point_tierUncheckedCreateInput) {
    return this.prisma.commission_point_tier.create({ data });
  }

  findPointTierById(id: number) {
    return this.prisma.commission_point_tier.findUnique({ where: { id } });
  }

  updatePointTier(id: number, data: Prisma.commission_point_tierUpdateInput) {
    return this.prisma.commission_point_tier.update({ where: { id }, data });
  }

  findPointTierIdById(id: number) {
    return this.prisma.commission_point_tier.findUnique({
      where: { id },
      select: { id: true },
    });
  }

  deletePointTier(id: number) {
    return this.prisma.commission_point_tier.delete({ where: { id } });
  }

  findActivePointTiers() {
    return this.prisma.commission_point_tier.findMany({
      where: { active: true },
      orderBy: [{ min_points: 'asc' }, { id: 'asc' }],
    });
  }

  findPointTierOverlapCandidates(excludeId?: number) {
    return this.prisma.commission_point_tier.findMany({
      where: {
        active: true,
        id: excludeId ? { not: excludeId } : undefined,
      },
      select: { id: true, label: true, min_points: true, max_points: true },
    });
  }

  // ── commission_package ───────────────────────────────────────────────────

  findAllCommissionPackages() {
    return this.prisma.commission_package.findMany({
      orderBy: [
        { origin_year: 'desc' },
        { origin_month: 'desc' },
        { id: 'desc' },
      ],
    });
  }

  findCommissionPackageByOriginPeriod(year: number, month: number) {
    return this.prisma.commission_package.findUnique({
      where: {
        origin_year_origin_month: {
          origin_year: year,
          origin_month: month,
        },
      },
    });
  }

  createCommissionPackage(data: Prisma.commission_packageUncheckedCreateInput) {
    return this.prisma.commission_package.create({ data });
  }

  updateCommissionPackage(
    id: number,
    data: Prisma.commission_packageUpdateInput,
  ) {
    return this.prisma.commission_package.update({ where: { id }, data });
  }

  findCommissionPackageById(id: number) {
    return this.prisma.commission_package.findUnique({ where: { id } });
  }

  findCommissionPackagesForPayrollPeriod(year: number, month: number) {
    return this.prisma.commission_package.findMany({
      where: {
        payment_year: year,
        payment_month: month,
        status: { in: ['CALCULATED', 'APPROVED', 'PACKAGED'] },
      },
      orderBy: [{ origin_year: 'asc' }, { origin_month: 'asc' }],
    });
  }

  findFirstUnannulledCommissionPackageForPayment(year: number, month: number) {
    return this.prisma.commission_package.findFirst({
      where: {
        payment_year: year,
        payment_month: month,
        status: { not: 'ANNULLED' },
      },
      select: { id: true, origin_year: true, origin_month: true },
    });
  }

  findUnapprovedCommissionPackagesForPayment(
    year: number,
    month: number,
    notIn: commission_package_status[],
  ) {
    return this.prisma.commission_package.findMany({
      where: {
        payment_year: year,
        payment_month: month,
        status: { notIn },
      },
      select: { id: true, origin_year: true, origin_month: true },
    });
  }

  findRecentApprovedCommissionPackages(
    year: number,
    client: Client = this.prisma,
  ) {
    return client.commission_package.findMany({
      where: {
        status: { in: ['APPROVED', 'PACKAGED', 'LIQUIDATED'] },
        payment_year: { lte: year },
      },
      orderBy: [
        { payment_year: 'desc' },
        { payment_month: 'desc' },
        { id: 'desc' },
      ],
      take: 12,
    });
  }

  // ── payroll_run ───────────────────────────────────────────────────────────

  findAllPayrollRuns() {
    return this.prisma.payroll_run.findMany({
      include: payrollRunInclude,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { id: 'desc' }],
    });
  }

  findPayrollRunByYearMonth(year: number, month: number) {
    return this.prisma.payroll_run.findUnique({
      where: { year_month: { year, month } },
      select: { id: true, status: true },
    });
  }

  findFirstActivePayrollRun() {
    return this.prisma.payroll_run.findFirst({
      where: { status: { not: 'ANNULLED' } },
      select: { id: true, year: true, month: true },
    });
  }

  createPayrollRun(
    data: Prisma.payroll_runUncheckedCreateInput,
    client: Client = this.prisma,
  ) {
    return client.payroll_run.create({ data, include: payrollRunInclude });
  }

  updatePayrollRunWithEmployees(
    id: number,
    data: Prisma.payroll_runUpdateInput,
    client: Client = this.prisma,
  ) {
    return client.payroll_run.update({
      where: { id },
      data,
      include: payrollRunInclude,
    });
  }

  deletePayrollEmployeeResultsByRun(
    runId: number,
    client: Client = this.prisma,
  ) {
    return client.payroll_employee_result.deleteMany({
      where: { payroll_run_id: runId },
    });
  }

  findPayrollRunStatusYearMonth(id: number) {
    return this.prisma.payroll_run.findUnique({
      where: { id },
      select: { id: true, status: true, year: true, month: true },
    });
  }

  updatePayrollRunStatus(id: number, data: Prisma.payroll_runUpdateInput) {
    return this.prisma.payroll_run.update({
      where: { id },
      data,
      include: payrollRunInclude,
    });
  }

  findPayrollRunStatus(id: number) {
    return this.prisma.payroll_run.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
  }

  findPayrollRunFull(id: number, client: Client = this.prisma) {
    return client.payroll_run.findUnique({ where: { id } });
  }

  updatePayrollRunTotals(
    id: number,
    data: Prisma.payroll_runUpdateInput,
    client: Client = this.prisma,
  ) {
    return client.payroll_run.update({
      where: { id },
      data,
      include: payrollRunInclude,
    });
  }

  // ── payroll_employee_result ──────────────────────────────────────────────

  findPayrollEmployeeResultWithComponents(
    id: number,
    client: Client = this.prisma,
  ) {
    return client.payroll_employee_result.findUnique({
      where: { id },
      include: { components: true },
    });
  }

  updatePayrollEmployeeResult(
    id: number,
    data: Prisma.payroll_employee_resultUpdateInput,
    client: Client = this.prisma,
  ) {
    return client.payroll_employee_result.update({ where: { id }, data });
  }

  findPayrollEmployeeResultsByRun(runId: number, client: Client = this.prisma) {
    return client.payroll_employee_result.findMany({
      where: { payroll_run_id: runId },
    });
  }

  // ── payroll_component ────────────────────────────────────────────────────

  findPayrollComponentWithContext(id: number, client: Client = this.prisma) {
    return client.payroll_component.findUnique({
      where: { id },
      include: {
        payroll_employee_result: {
          include: {
            payroll_run: true,
            components: { orderBy: { id: 'asc' } },
          },
        },
      },
    });
  }

  updatePayrollComponent(
    id: number,
    data: Prisma.payroll_componentUpdateInput,
    client: Client = this.prisma,
  ) {
    return client.payroll_component.update({ where: { id }, data });
  }

  // ── vacation_period (delegate) ───────────────────────────────────────────

  findVacationPeriodsInMonth(monthStart: Date, nextMonthStart: Date) {
    return this.vacationPeriodDelegate(this.prisma).findMany({
      where: {
        start_date: { lt: nextMonthStart },
        end_date: { gte: monthStart },
      },
      orderBy: [{ start_date: 'asc' }, { id: 'asc' }],
    });
  }

  createVacationPeriod(data: {
    employee_profile_id: number;
    user_id: number;
    start_date: Date;
    end_date: Date;
    notes: string | null;
  }) {
    return this.vacationPeriodDelegate(this.prisma).create({ data });
  }

  findVacationPeriodById(id: number) {
    return this.vacationPeriodDelegate(this.prisma).findUnique({
      where: { id },
    });
  }

  updateVacationPeriodStatus(id: number, status: 'ANNULLED') {
    return this.vacationPeriodDelegate(this.prisma).update({
      where: { id },
      data: { status },
    });
  }

  findActiveVacationPeriodsInRange(
    userId: number,
    monthStart: Date,
    nextMonthStart: Date,
    client: Client = this.prisma,
  ) {
    return this.vacationPeriodDelegate(client).findMany({
      where: {
        user_id: userId,
        status: 'ACTIVE',
        start_date: { lt: nextMonthStart },
        end_date: { gte: monthStart },
      },
    });
  }

  // ── legal_deduction_rule (delegate) ──────────────────────────────────────

  findLegalDeductionRules() {
    return this.legalDeductionRuleDelegate(this.prisma).findMany({
      orderBy: [
        { active: 'desc' },
        { type: 'asc' },
        { provider_name: 'asc' },
        { effective_from: 'desc' },
      ],
    });
  }

  createLegalDeductionRule(data: Record<string, unknown>) {
    return this.legalDeductionRuleDelegate(this.prisma).create({ data });
  }

  updateLegalDeductionRule(id: number, data: Record<string, unknown>) {
    return this.legalDeductionRuleDelegate(this.prisma).update({
      where: { id },
      data,
    });
  }

  deleteLegalDeductionRule(id: number) {
    return this.legalDeductionRuleDelegate(this.prisma).delete({
      where: { id },
    });
  }

  findLegalDeductionRuleById(id: number, client: Client = this.prisma) {
    return this.legalDeductionRuleDelegate(client).findUnique({
      where: { id },
    });
  }

  findApplicableLegalDeductionRules(
    periodDate: Date,
    client: Client = this.prisma,
  ) {
    return this.legalDeductionRuleDelegate(client).findMany({
      where: {
        active: true,
        effective_from: { lte: periodDate },
        OR: [{ effective_to: null }, { effective_to: { gte: periodDate } }],
      },
      orderBy: [{ effective_from: 'desc' }, { id: 'desc' }],
    });
  }

  // ── sale_record ───────────────────────────────────────────────────────────

  findSalesForCommercialPeriod(userIds: number[], start: Date, end: Date) {
    return this.prisma.sale_record.findMany({
      where: {
        deleted_at: null,
        seller_user_id: { in: userIds },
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
  }

  // ── usuarios ──────────────────────────────────────────────────────────────

  findActiveUserById(id: number) {
    return this.prisma.usuarios.findFirst({
      where: { id, cancelado: false },
      select: { id: true },
    });
  }
}
