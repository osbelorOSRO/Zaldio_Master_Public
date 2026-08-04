import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  commission_package,
  commission_package_status,
  commission_point_tier,
  holiday_calendar,
  holiday_type,
  payroll_component_type,
  payroll_run_status,
} from '@prisma/client';
import { ApplyLegalDeductionsDto } from './dto/apply-legal-deductions.dto';
import { ApplyVacationBonusDto } from './dto/apply-vacation-bonus.dto';
import { CreateLegalDeductionRuleDto } from './dto/create-legal-deduction-rule.dto';
import { CreateVacationPeriodDto } from './dto/create-vacation-period.dto';
import {
  RemunerationsRepository,
  type EmployeeProfile,
  type PayrollRunWithDetails,
  type VacationPeriodRow,
  type LegalDeductionRuleRow,
} from './repositories/remunerations.repository';
import { CreateCommissionPointTierDto } from './dto/create-commission-point-tier.dto';
import { ImportHolidaysCsvDto } from './dto/import-holidays-csv.dto';
import { UpdateCommissionPointTierDto } from './dto/update-commission-point-tier.dto';
import {
  QUALITY_BONUS_OPTIONS,
  type QualityBonusAmount,
} from './dto/update-commission-package-quality-bonus.dto';
import { UpdateLegalDeductionRuleDto } from './dto/update-legal-deduction-rule.dto';
import { CreateSalaryHistoryEntryDto } from './dto/create-salary-history-entry.dto';
import { CreatePrevisionesHistoryEntryDto } from './dto/create-previsiones-history-entry.dto';
import { CreateVacationLegalPeriodDto } from './dto/create-vacation-legal-period.dto';
import { CreateVacationRequestDto } from './dto/create-vacation-request.dto';
import { UpsertEmployeeProfileDto } from './dto/upsert-employee-profile.dto';
import {
  APPROVED_FOR_PAYROLL_COMMISSION_PACKAGE_STATUSES,
  CommissionPackageLifecycle,
  PayrollCommissionEligibility,
  PayrollRunLifecycle,
  PayrollSequencePolicy,
  resolvePreviousPayrollPeriod,
  type CommercialPeriod,
  type PayrollPeriod,
} from './remunerations.policies';
import {
  countWeekdaysUtc,
  formatDateOnlyUtc,
  monthUtcRange,
  parseDateOnlyToUtcDate,
} from '../shared/date-only';
export {
  CommissionPackageLifecycle,
  PayrollCommissionEligibility,
  PayrollRunLifecycle,
  PayrollSequencePolicy,
  VacationDomainBoundary,
  resolvePreviousPayrollPeriod,
} from './remunerations.policies';
export type {
  CommercialPeriod,
  CommissionPackageLifecycle as CommissionPackageLifecycleState,
  PaymentPeriod,
  PayrollPeriod,
  PayrollRunLifecycle as PayrollRunLifecycleState,
} from './remunerations.policies';

export type EmployeeSalaryHistoryRecord = {
  id: number;
  employee_profile_id: number;
  effective_from: string;
  base_salary: number;
  fixed_gratification: number;
  notes: string | null;
  created_at: string;
};

export type EmployeePrevisionesHistoryRecord = {
  id: number;
  employee_profile_id: number;
  effective_from: string;
  health_provider: string | null;
  pension_provider: string | null;
  compensation_fund: string | null;
  unemployment_insurance: string | null;
  mutual_provider: string | null;
  notes: string | null;
  created_at: string;
};

export type EmployeeVacationLegalPeriod = {
  id: number;
  employee_profile_id: number;
  period_start: string;
  period_end: string;
  total_days: number;
  notes: string | null;
  created_at: string;
  days_used: number;
  days_available: number;
  requests: EmployeeVacationRequest[];
};

export type EmployeeVacationRequest = {
  id: number;
  legal_period_id: number;
  employee_profile_id: number;
  start_date: string;
  end_date: string;
  working_days_count: number;
  status: 'ACTIVE' | 'ANNULLED';
  notes: string | null;
  created_at: string;
};

export type RequestVacationCommand = {
  userId: number;
  dto: CreateVacationRequestDto;
};

export type GenerateCommissionPackageCommand = {
  commercialPeriod: CommercialPeriod;
};

export type UpdateCommissionPackageQualityBonusCommand = {
  packageId: number;
  employeeProfileId: number;
  amount: QualityBonusAmount;
};

export type GeneratePayrollDraftCommand = {
  payrollPeriod: PayrollPeriod;
};

export type SalaryHistoryCommand = {
  userId: number;
  dto: CreateSalaryHistoryEntryDto;
};

export type VacationEntitlement = EmployeeVacationLegalPeriod;

export type VacationBonusPeriod = VacationPeriodSummary;

export type CompensationSnapshot = {
  base_salary: number;
  fixed_gratification: number;
  health_provider: string | null;
  pension_provider: string | null;
  compensation_fund: string | null;
  unemployment_insurance: string | null;
  mutual_provider: string | null;
};

export type CommissionPointTier = {
  id: number;
  label: string;
  min_points: number;
  max_points: number | null;
  bonus_amount: number;
  active: boolean;
  created_at: Date;
  updated_at: Date;
};

export type LegalDeductionRule = {
  id: number;
  type: 'AFP' | 'HEALTH' | 'UNEMPLOYMENT' | 'OTHER';
  provider_name: string;
  label: string;
  percentage: number;
  fixed_amount: number;
  taxable_base: string;
  effective_from: string;
  effective_to: string | null;
  active: boolean;
  created_at: Date;
  updated_at: Date;
};

export type CommercialPeriodPreview = {
  year: number;
  month: number;
  minimum_points: number;
  maximum_commissionable_points: number;
  employees: CommercialEmployeePreview[];
  totals: {
    total_points: number;
    commissionable_points: number;
    point_bonus: number;
    sales_commission: number;
    quality_bonus: number;
    commercial_variable: number;
    sales_count: number;
  };
};

export type CommercialPeriodResult = CommercialPeriodPreview;

export type CommercialEmployeePreview = {
  user_id: number;
  employee_profile_id: number;
  username: string;
  full_name: string;
  run: string | null;
  role_type: string;
  supervisor_user_id: number | null;
  supervisor_name: string | null;
  total_points: number;
  commissionable_points: number;
  sales_count: number;
  gross_sales_commission: number;
  sales_commission: number;
  point_bonus: number;
  quality_bonus: number;
  commercial_variable: number;
  tier: {
    id: number;
    label: string;
    min_points: number;
    max_points: number | null;
  } | null;
  qualifies: boolean;
  warnings: string[];
};

export type CommissionPackageSummary = {
  id: number;
  origin_year: number;
  origin_month: number;
  payment_year: number;
  payment_month: number;
  status: commission_package_status;
  employee_count: number;
  sales_count: number;
  total_points: number;
  commissionable_points: number;
  point_bonus_total: number;
  sales_commission_total: number;
  quality_bonus_total: number;
  commercial_variable_total: number;
  calculated_at: Date;
  approved_at: Date | null;
  annulled_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type HolidayCalendarEntry = {
  id: number;
  date: string;
  year: number;
  name: string;
  type: holiday_type;
  paid: boolean;
  active: boolean;
  source_label: string | null;
  created_at: Date;
  updated_at: Date;
};

export type ImportHolidaysResult = {
  year: number;
  imported: number;
  replaced: boolean;
};

export type MonthlyCalendarSummary = {
  year: number;
  month: number;
  policy: {
    labor_days: 'MONDAY_TO_FRIDAY';
    saturdays: 'EXCLUDED';
    payable_non_working_days: 'SUNDAYS_AND_PAID_ACTIVE_WEEKDAY_HOLIDAYS';
  };
  labor_days_count: number;
  sundays_count: number;
  saturdays_excluded_count: number;
  paid_weekday_holidays_count: number;
  ignored_saturday_holidays_count: number;
  payable_non_working_days_count: number;
  labor_days: string[];
  sundays: string[];
  saturdays_excluded: string[];
  paid_weekday_holidays: HolidayCalendarEntry[];
  ignored_saturday_holidays: HolidayCalendarEntry[];
  payable_non_working_days: string[];
};

export type WeeklyRestPreview = {
  package_id: number;
  origin_year: number;
  origin_month: number;
  payment_year: number;
  payment_month: number;
  labor_days_count: number;
  payable_non_working_days_count: number;
  employees: WeeklyRestEmployeePreview[];
  totals: {
    point_bonus: number;
    sales_commission: number;
    quality_bonus: number;
    commercial_variable: number;
    weekly_rest: number;
  };
};

export type WeeklyRestEmployeePreview = {
  user_id: number;
  employee_profile_id: number;
  username: string;
  full_name: string;
  run: string | null;
  point_bonus: number;
  sales_commission: number;
  quality_bonus: number;
  commercial_variable: number;
  weekly_rest: number;
};

export type MonthlyPayrollPreview = {
  year: number;
  month: number;
  policy: {
    commission_delay_months: 1;
    quality_bonus: 'COMMISSION_PACKAGE_MANUAL';
    vacation_bonus: 'MANUAL_PENDING';
    legal_discounts: 'MANUAL_PENDING';
  };
  packages: CommissionPackageSummary[];
  labor_days_count: number;
  payable_non_working_days_count: number;
  employees: MonthlyPayrollEmployeePreview[];
  totals: {
    base_salary: number;
    fixed_gratification: number;
    point_bonus: number;
    sales_commission: number;
    weekly_rest: number;
    quality_bonus: number;
    vacation_bonus: number;
    taxable_gross: number;
    legal_discounts: number;
    net_payable_estimate: number;
  };
};

export type PayrollCalculationResult = MonthlyPayrollPreview;

export type MonthlyPayrollEmployeePreview = {
  user_id: number;
  employee_profile_id: number;
  username: string;
  full_name: string;
  run: string | null;
  base_salary: number;
  fixed_gratification: number;
  point_bonus: number;
  sales_commission: number;
  weekly_rest: number;
  quality_bonus: number;
  vacation_bonus: number;
  taxable_gross: number;
  legal_discounts: number;
  net_payable_estimate: number;
  package_ids: number[];
  warnings: string[];
};

export type PayrollRunSummary = {
  id: number;
  year: number;
  month: number;
  status: payroll_run_status;
  employee_count: number;
  package_count: number;
  labor_days_count: number;
  payable_non_working_days_count: number;
  base_salary_total: number;
  fixed_gratification_total: number;
  point_bonus_total: number;
  sales_commission_total: number;
  weekly_rest_total: number;
  quality_bonus_total: number;
  vacation_bonus_total: number;
  taxable_gross_total: number;
  legal_discounts_total: number;
  net_payable_total: number;
  package_ids: number[];
  calculated_at: Date;
  approved_at: Date | null;
  paid_at: Date | null;
  annulled_at: Date | null;
  created_at: Date;
  updated_at: Date;
  employee_results: PayrollEmployeeResultSummary[];
};

export type PayrollEmployeeResultSummary = {
  id: number;
  employee_profile_id: number;
  user_id: number;
  username: string;
  full_name: string;
  run: string | null;
  base_salary: number;
  fixed_gratification: number;
  point_bonus: number;
  sales_commission: number;
  weekly_rest: number;
  quality_bonus: number;
  vacation_bonus: number;
  taxable_gross: number;
  legal_discounts: number;
  net_payable_estimate: number;
  package_ids: number[];
  warnings: string[];
  components: PayrollComponentSummary[];
};

export type PayrollComponentSummary = {
  id: number;
  type: payroll_component_type;
  label: string;
  amount: number;
  taxable: boolean;
  editable: boolean;
  source: string;
};

export type VacationPeriodSummary = {
  id: number;
  employee_profile_id: number;
  user_id: number;
  start_date: string;
  end_date: string;
  status: 'ACTIVE' | 'ANNULLED';
  notes: string | null;
  created_at: Date;
  updated_at: Date;
};

type LegalDeductionEmployeeProfile = {
  pension_provider: string | null;
  health_provider: string | null;
  unemployment_insurance: string | null;
  contract_type?: 'INDEFINITE' | 'FIXED_TERM' | 'WORK_OR_SERVICE';
};

type LegalDeductionComponent = {
  type: 'AFP_BASE' | 'AFP_COMMISSION' | 'HEALTH' | 'UNEMPLOYMENT';
  provider: string | null;
  percentage: number;
  amount: number;
  rule_id: number | null;
  note: string | null;
};

type LegalDeductionCalculation = {
  amount: number;
  metadata: Prisma.InputJsonValue;
};

type SaleContribution = {
  seller_user_id: number | null;
  points: Prisma.Decimal;
  offers_price: number;
};

const MINIMUM_COMMISSION_POINTS = 20;
const MAXIMUM_COMMISSIONABLE_POINTS = 100;

@Injectable()
export class RemunerationsService {
  constructor(private readonly repo: RemunerationsRepository) {}

  listEmployeeProfiles(): Promise<EmployeeProfile[]> {
    return this.repo.findAllEmployeeProfiles();
  }

  async upsertEmployeeProfile(
    dto: UpsertEmployeeProfileDto & { user_id: number },
  ): Promise<EmployeeProfile> {
    await this.assertUserExists(dto.user_id);
    await this.assertSupervisorIsValid(dto.user_id, dto.supervisor_user_id);

    const data = this.toProfileData(dto);

    return this.repo.upsertEmployeeProfile(dto.user_id, data);
  }

  async deleteEmployeeProfile(
    userId: number,
  ): Promise<{ ok: boolean; userId: number }> {
    const profile = await this.repo.findEmployeeProfileId(userId);

    if (!profile) {
      throw new NotFoundException(
        `Perfil laboral de usuario #${userId} no encontrado`,
      );
    }

    await this.repo.deleteEmployeeProfile(userId);
    return { ok: true, userId };
  }

  async getSalaryHistory(
    userId: number,
  ): Promise<EmployeeSalaryHistoryRecord[]> {
    const profile = await this.repo.findEmployeeProfileId(userId);
    if (!profile) {
      throw new NotFoundException(
        `Perfil laboral de usuario #${userId} no encontrado`,
      );
    }
    const records = await this.repo.findSalaryHistoryByProfile(profile.id);
    return records.map((r) => this.mapSalaryHistoryRecord(r));
  }

  addSalaryHistoryEntry(
    userId: number,
    dto: CreateSalaryHistoryEntryDto,
  ): Promise<EmployeeSalaryHistoryRecord> {
    return this.applySalaryHistoryChange({ userId, dto });
  }

  private applySalaryHistoryChange(
    command: SalaryHistoryCommand,
  ): Promise<EmployeeSalaryHistoryRecord> {
    const { userId, dto } = command;
    return this.repo.runInTransaction(async (tx) => {
      const profile = await this.repo.findEmployeeProfileId(userId, tx);
      if (!profile) {
        throw new NotFoundException(
          `Perfil laboral de usuario #${userId} no encontrado`,
        );
      }

      const record = await this.repo.createSalaryHistoryEntry(
        {
          employee_profile_id: profile.id,
          effective_from: parseDateOnlyToUtcDate(dto.effective_from),
          base_salary: dto.base_salary,
          fixed_gratification: dto.fixed_gratification,
          notes: dto.notes?.trim() ?? null,
        },
        tx,
      );

      await this.syncSalarySnapshot(tx, profile.id);
      return this.mapSalaryHistoryRecord(record);
    });
  }

  deleteSalaryHistoryEntry(id: number): Promise<{ ok: boolean; id: number }> {
    return this.repo.runInTransaction(async (tx) => {
      const record = await this.repo.findSalaryHistoryEntry(id, tx);
      if (!record) {
        throw new NotFoundException(
          `Registro de historial salarial #${id} no encontrado`,
        );
      }

      const count = await this.repo.countSalaryHistoryByProfile(
        record.employee_profile_id,
        tx,
      );
      if (count <= 1) {
        throw new ConflictException(
          'No se puede eliminar el único registro de historial salarial. Debe existir al menos uno.',
        );
      }

      await this.repo.deleteSalaryHistoryEntry(id, tx);
      await this.syncSalarySnapshot(tx, record.employee_profile_id);
      return { ok: true, id };
    });
  }

  private async syncSalarySnapshot(
    client: Prisma.TransactionClient,
    profileId: number,
  ): Promise<void> {
    const latest = await this.repo.findLatestSalaryHistory(profileId, client);
    if (latest) {
      await this.repo.updateEmployeeProfileSalary(
        profileId,
        {
          base_salary: latest.base_salary,
          fixed_gratification: latest.fixed_gratification,
        },
        client,
      );
    }
  }

  private async syncPrevisionesSnapshot(
    client: Prisma.TransactionClient,
    profileId: number,
  ): Promise<void> {
    const latest = await this.repo.findLatestPrevisionesHistory(
      profileId,
      client,
    );
    if (latest) {
      await this.repo.updateEmployeeProfilePrevisiones(
        profileId,
        {
          health_provider: latest.health_provider,
          pension_provider: latest.pension_provider,
          compensation_fund: latest.compensation_fund,
          unemployment_insurance: latest.unemployment_insurance,
          mutual_provider: latest.mutual_provider,
        },
        client,
      );
    }
  }

  private mapSalaryHistoryRecord(
    r: Pick<
      Prisma.employee_salary_historyGetPayload<Record<string, never>>,
      | 'id'
      | 'employee_profile_id'
      | 'effective_from'
      | 'base_salary'
      | 'fixed_gratification'
      | 'notes'
      | 'created_at'
    >,
  ): EmployeeSalaryHistoryRecord {
    return {
      id: r.id,
      employee_profile_id: r.employee_profile_id,
      effective_from: r.effective_from.toISOString().slice(0, 10),
      base_salary: r.base_salary,
      fixed_gratification: r.fixed_gratification,
      notes: r.notes,
      created_at: r.created_at.toISOString(),
    };
  }

  // ── Previsiones history ──────────────────────────────────────────────────

  async getPrevisionesHistory(
    userId: number,
  ): Promise<EmployeePrevisionesHistoryRecord[]> {
    const profile = await this.repo.findEmployeeProfileId(userId);
    if (!profile) {
      throw new NotFoundException(
        `Perfil laboral de usuario #${userId} no encontrado`,
      );
    }
    const records = await this.repo.findPrevisionesHistoryByProfile(profile.id);
    return records.map((r) => this.mapPrevisionesHistoryRecord(r));
  }

  addPrevisionesHistoryEntry(
    userId: number,
    dto: CreatePrevisionesHistoryEntryDto,
  ): Promise<EmployeePrevisionesHistoryRecord> {
    return this.repo.runInTransaction(async (tx) => {
      const profile = await this.repo.findEmployeeProfileId(userId, tx);
      if (!profile) {
        throw new NotFoundException(
          `Perfil laboral de usuario #${userId} no encontrado`,
        );
      }

      const record = await this.repo.createPrevisionesHistoryEntry(
        {
          employee_profile_id: profile.id,
          effective_from: parseDateOnlyToUtcDate(dto.effective_from),
          health_provider: this.normalizeText(dto.health_provider),
          pension_provider: this.normalizeText(dto.pension_provider),
          compensation_fund: this.normalizeText(dto.compensation_fund),
          unemployment_insurance: this.normalizeText(
            dto.unemployment_insurance,
          ),
          mutual_provider: this.normalizeText(dto.mutual_provider),
          notes: dto.notes?.trim() ?? null,
        },
        tx,
      );

      await this.syncPrevisionesSnapshot(tx, profile.id);
      return this.mapPrevisionesHistoryRecord(record);
    });
  }

  deletePrevisionesHistoryEntry(
    id: number,
  ): Promise<{ ok: boolean; id: number }> {
    return this.repo.runInTransaction(async (tx) => {
      const record = await this.repo.findPrevisionesHistoryEntry(id, tx);
      if (!record) {
        throw new NotFoundException(
          `Registro de historial de previsiones #${id} no encontrado`,
        );
      }

      const count = await this.repo.countPrevisionesHistoryByProfile(
        record.employee_profile_id,
        tx,
      );
      if (count <= 1) {
        throw new ConflictException(
          'No se puede eliminar el único registro de previsiones. Debe existir al menos uno.',
        );
      }

      await this.repo.deletePrevisionesHistoryEntry(id, tx);
      await this.syncPrevisionesSnapshot(tx, record.employee_profile_id);
      return { ok: true, id };
    });
  }

  private mapPrevisionesHistoryRecord(
    r: Prisma.employee_previsiones_historyGetPayload<Record<string, never>>,
  ): EmployeePrevisionesHistoryRecord {
    return {
      id: r.id,
      employee_profile_id: r.employee_profile_id,
      effective_from: r.effective_from.toISOString().slice(0, 10),
      health_provider: r.health_provider,
      pension_provider: r.pension_provider,
      compensation_fund: r.compensation_fund,
      unemployment_insurance: r.unemployment_insurance,
      mutual_provider: r.mutual_provider,
      notes: r.notes,
      created_at: r.created_at.toISOString(),
    };
  }

  // ── Vacation legal periods & requests ───────────────────────────────────

  async getVacationLegalPeriods(
    userId: number,
  ): Promise<EmployeeVacationLegalPeriod[]> {
    const profile = await this.repo.findEmployeeProfileId(userId);
    if (!profile) {
      throw new NotFoundException(
        `Perfil laboral de usuario #${userId} no encontrado`,
      );
    }
    const periods = await this.repo.findVacationLegalPeriodsByProfile(
      profile.id,
    );
    return periods.map((p) => this.mapVacationLegalPeriod(p));
  }

  async createVacationLegalPeriod(
    userId: number,
    dto: CreateVacationLegalPeriodDto,
  ): Promise<EmployeeVacationLegalPeriod> {
    const profile = await this.repo.findEmployeeProfileId(userId);
    if (!profile) {
      throw new NotFoundException(
        `Perfil laboral de usuario #${userId} no encontrado`,
      );
    }

    const start = parseDateOnlyToUtcDate(dto.period_start);
    const end = parseDateOnlyToUtcDate(dto.period_end);
    if (end <= start) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la fecha de inicio del período.',
      );
    }

    const period = await this.repo.createVacationLegalPeriod({
      employee_profile_id: profile.id,
      period_start: start,
      period_end: end,
      total_days: dto.total_days,
      notes: dto.notes?.trim() ?? null,
    });

    return this.mapVacationLegalPeriod(period);
  }

  async deleteVacationLegalPeriod(
    id: number,
  ): Promise<{ ok: boolean; id: number }> {
    const period = await this.repo.findVacationLegalPeriodForDelete(id);
    if (!period) {
      throw new NotFoundException(
        `Período legal de vacaciones #${id} no encontrado`,
      );
    }
    if (period._count.requests > 0) {
      throw new ConflictException(
        'No se puede eliminar un período que tiene solicitudes activas. Anule las solicitudes primero.',
      );
    }
    await this.repo.deleteVacationLegalPeriod(id);
    return { ok: true, id };
  }

  createVacationRequest(
    userId: number,
    dto: CreateVacationRequestDto,
  ): Promise<EmployeeVacationLegalPeriod> {
    return this.requestVacation({ userId, dto });
  }

  private async requestVacation(
    command: RequestVacationCommand,
  ): Promise<EmployeeVacationLegalPeriod> {
    const { userId, dto } = command;
    const profile = await this.repo.findEmployeeProfileId(userId);
    if (!profile) {
      throw new NotFoundException(
        `Perfil laboral de usuario #${userId} no encontrado`,
      );
    }

    const start = parseDateOnlyToUtcDate(dto.start_date);
    const end = parseDateOnlyToUtcDate(dto.end_date);
    if (end < start) {
      throw new BadRequestException(
        'La fecha de fin no puede ser anterior a la fecha de inicio.',
      );
    }

    const workingDays = await this.countWorkingDaysInRange(start, end);
    if (workingDays === 0) {
      throw new BadRequestException(
        'El rango seleccionado no contiene días hábiles.',
      );
    }

    return this.repo.runInTransaction(
      async (tx) => {
        const period =
          await this.repo.findVacationLegalPeriodWithActiveRequests(
            dto.legal_period_id,
            tx,
          );
        if (!period || period.employee_profile_id !== profile.id) {
          throw new NotFoundException(
            `Período legal #${dto.legal_period_id} no encontrado`,
          );
        }

        const daysUsed = period.requests.reduce(
          (sum, r) => sum + r.working_days_count,
          0,
        );
        if (daysUsed + workingDays > period.total_days) {
          throw new ConflictException(
            `Días insuficientes en el período. Usados: ${daysUsed}, solicitados: ${workingDays}, disponibles: ${period.total_days - daysUsed}.`,
          );
        }

        await this.repo.createVacationRequest(
          {
            legal_period_id: dto.legal_period_id,
            employee_profile_id: profile.id,
            start_date: start,
            end_date: end,
            working_days_count: workingDays,
            status: 'ACTIVE',
            notes: dto.notes?.trim() ?? null,
          },
          tx,
        );

        const updated =
          await this.repo.findVacationLegalPeriodOrThrowWithRequests(
            dto.legal_period_id,
            tx,
          );
        return this.mapVacationLegalPeriod(updated);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async annulVacationRequest(id: number): Promise<{ ok: boolean; id: number }> {
    const request = await this.repo.findVacationRequest(id);
    if (!request) {
      throw new NotFoundException(
        `Solicitud de vacaciones #${id} no encontrada`,
      );
    }
    if (request.status === 'ANNULLED') {
      throw new ConflictException('La solicitud ya está anulada.');
    }
    await this.repo.updateVacationRequestStatus(id, 'ANNULLED');
    return { ok: true, id };
  }

  private mapVacationLegalPeriod(
    p: Prisma.employee_vacation_legal_periodGetPayload<{
      include: { requests: true };
    }>,
  ): EmployeeVacationLegalPeriod {
    const requests: EmployeeVacationRequest[] = p.requests.map((r) => ({
      id: r.id,
      legal_period_id: r.legal_period_id,
      employee_profile_id: r.employee_profile_id,
      start_date: r.start_date.toISOString().slice(0, 10),
      end_date: r.end_date.toISOString().slice(0, 10),
      working_days_count: r.working_days_count,
      status: r.status as 'ACTIVE' | 'ANNULLED',
      notes: r.notes,
      created_at: r.created_at.toISOString(),
    }));
    const daysUsed = requests
      .filter((r) => r.status === 'ACTIVE')
      .reduce((sum, r) => sum + r.working_days_count, 0);
    return {
      id: p.id,
      employee_profile_id: p.employee_profile_id,
      period_start: p.period_start.toISOString().slice(0, 10),
      period_end: p.period_end.toISOString().slice(0, 10),
      total_days: p.total_days,
      notes: p.notes,
      created_at: p.created_at.toISOString(),
      days_used: daysUsed,
      days_available: p.total_days - daysUsed,
      requests,
    };
  }

  private async countWorkingDaysInRange(
    start: Date,
    end: Date,
  ): Promise<number> {
    const year = start.getFullYear();
    const endYear = end.getFullYear();
    const allHolidays = await this.repo.findHolidaysByYearsPaidActive(
      year === endYear ? [year] : [year, endYear],
    );
    const holidaySet = new Set(
      allHolidays.map((h) => formatDateOnlyUtc(h.date)),
    );
    return countWeekdaysUtc(start, end, holidaySet);
  }

  async listLegalDeductionRules(): Promise<LegalDeductionRule[]> {
    const rules = await this.repo.findLegalDeductionRules();
    return rules.map((rule) => this.mapLegalDeductionRule(rule));
  }

  async createLegalDeductionRule(
    dto: CreateLegalDeductionRuleDto,
  ): Promise<LegalDeductionRule> {
    const data = this.toLegalDeductionRuleData(dto);
    const rule = await this.repo.createLegalDeductionRule(data);
    return this.mapLegalDeductionRule(rule);
  }

  async updateLegalDeductionRule(
    id: number,
    dto: UpdateLegalDeductionRuleDto,
  ): Promise<LegalDeductionRule> {
    await this.assertLegalDeductionRuleExists(id);
    const data = this.toLegalDeductionRuleData(dto);
    const rule = await this.repo.updateLegalDeductionRule(id, data);
    return this.mapLegalDeductionRule(rule);
  }

  async deleteLegalDeductionRule(
    id: number,
  ): Promise<{ ok: boolean; id: number }> {
    await this.assertLegalDeductionRuleExists(id);
    await this.repo.deleteLegalDeductionRule(id);
    return { ok: true, id };
  }

  async listPointTiers(): Promise<CommissionPointTier[]> {
    const tiers = await this.repo.findAllPointTiers();
    return tiers.map((tier) => this.mapPointTier(tier));
  }

  async createPointTier(
    dto: CreateCommissionPointTierDto,
  ): Promise<CommissionPointTier> {
    this.assertLabel(dto.label);
    this.assertPointTierShape(dto.min_points, dto.max_points);
    if (dto.active ?? true) {
      await this.assertNoPointTierOverlap(dto.min_points, dto.max_points);
    }

    const tier = await this.repo.createPointTier({
      label: dto.label.trim(),
      min_points: dto.min_points,
      max_points: dto.max_points,
      bonus_amount: dto.bonus_amount,
      active: dto.active ?? true,
    });
    return this.mapPointTier(tier);
  }

  async updatePointTier(
    id: number,
    dto: UpdateCommissionPointTierDto,
  ): Promise<CommissionPointTier> {
    const current = await this.repo.findPointTierById(id);
    if (!current) {
      throw new NotFoundException(`Tramo de puntos #${id} no encontrado`);
    }

    const nextMin = dto.min_points ?? Number(current.min_points);
    const nextMax = Object.prototype.hasOwnProperty.call(dto, 'max_points')
      ? dto.max_points
      : current.max_points !== null
        ? Number(current.max_points)
        : null;
    const nextActive = dto.active ?? current.active;
    if (dto.label !== undefined) this.assertLabel(dto.label);
    this.assertPointTierShape(nextMin, nextMax);
    if (nextActive) {
      await this.assertNoPointTierOverlap(nextMin, nextMax, id);
    }

    const tier = await this.repo.updatePointTier(id, {
      label: dto.label?.trim(),
      min_points: dto.min_points,
      max_points: dto.max_points,
      bonus_amount: dto.bonus_amount,
      active: dto.active,
    });
    return this.mapPointTier(tier);
  }

  async deletePointTier(id: number): Promise<{ ok: boolean; id: number }> {
    const current = await this.repo.findPointTierIdById(id);
    if (!current) {
      throw new NotFoundException(`Tramo de puntos #${id} no encontrado`);
    }
    await this.repo.deletePointTier(id);
    return { ok: true, id };
  }

  async previewCommercialPeriod(
    year: number,
    month: number,
  ): Promise<CommercialPeriodPreview> {
    return this.mapCommercialPeriodPreview(
      await this.calculateCommercialPeriod({ year, month }),
    );
  }

  private async calculateCommercialPeriod(
    period: CommercialPeriod,
  ): Promise<CommercialPeriodResult> {
    const { year, month } = period;
    this.assertPeriod(year, month);

    const profiles = await this.repo.findActiveEmployeeProfiles();
    const userIds = profiles.map((profile) => profile.user_id);
    const salesPeriod = monthUtcRange(year, month);

    const sales = userIds.length
      ? await this.repo.findSalesForCommercialPeriod(
          userIds,
          salesPeriod.start,
          salesPeriod.end,
        )
      : [];

    const salesByUser = this.groupSalesByUser(sales);
    const activeTiers = await this.repo.findActivePointTiers();
    const tiers = activeTiers.map((tier) => this.mapPointTier(tier));

    const employees = profiles.map((profile) =>
      this.buildCommercialEmployeePreview(
        profile,
        salesByUser.get(profile.user_id) ?? [],
        tiers,
      ),
    );

    return {
      year,
      month,
      minimum_points: MINIMUM_COMMISSION_POINTS,
      maximum_commissionable_points: MAXIMUM_COMMISSIONABLE_POINTS,
      employees,
      totals: {
        total_points: this.sum(employees, 'total_points'),
        commissionable_points: this.sum(employees, 'commissionable_points'),
        point_bonus: this.sum(employees, 'point_bonus'),
        sales_commission: this.sum(employees, 'sales_commission'),
        quality_bonus: this.sum(employees, 'quality_bonus'),
        commercial_variable: this.sum(employees, 'commercial_variable'),
        sales_count: this.sum(employees, 'sales_count'),
      },
    };
  }

  private mapCommercialPeriodPreview(
    result: CommercialPeriodResult,
  ): CommercialPeriodPreview {
    return JSON.parse(JSON.stringify(result)) as CommercialPeriodPreview;
  }

  async listCommissionPackages(): Promise<CommissionPackageSummary[]> {
    const packages = await this.repo.findAllCommissionPackages();
    return packages.map((commissionPackage) =>
      this.mapCommissionPackage(commissionPackage),
    );
  }

  generateCommissionPackage(
    year: number,
    month: number,
  ): Promise<CommissionPackageSummary> {
    return this.generateCommissionPackageFromPeriod({
      commercialPeriod: { year, month },
    });
  }

  private async generateCommissionPackageFromPeriod(
    command: GenerateCommissionPackageCommand,
  ): Promise<CommissionPackageSummary> {
    const { year, month } = command.commercialPeriod;
    this.assertPeriod(year, month);
    const existing = await this.repo.findCommissionPackageByOriginPeriod(
      year,
      month,
    );

    if (
      existing &&
      !CommissionPackageLifecycle.canRegenerate(existing.status)
    ) {
      throw new ConflictException(
        'El paquete ya está aprobado o cerrado. Anula o genera un ajuste explícito antes de recalcular.',
      );
    }

    const result = await this.calculateCommercialPeriod({ year, month });
    const paymentPeriod = this.calculatePaymentPeriod(year, month);
    const snapshot = this.buildCommissionPackageSnapshot(result);
    const data = {
      payment_year: paymentPeriod.year,
      payment_month: paymentPeriod.month,
      status: 'CALCULATED' as const,
      employee_count: result.employees.length,
      sales_count: result.totals.sales_count,
      total_points: result.totals.total_points,
      commissionable_points: result.totals.commissionable_points,
      point_bonus_total: result.totals.point_bonus,
      sales_commission_total: result.totals.sales_commission,
      commercial_variable_total: result.totals.commercial_variable,
      snapshot,
      calculated_at: new Date(),
      approved_at: null,
      annulled_at: null,
    };

    const commissionPackage = existing
      ? await this.repo.updateCommissionPackage(existing.id, data)
      : await this.repo.createCommissionPackage({
          origin_year: year,
          origin_month: month,
          ...data,
        });

    return this.mapCommissionPackage(commissionPackage);
  }

  async approveCommissionPackage(
    id: number,
  ): Promise<CommissionPackageSummary> {
    const current = await this.findCommissionPackageOrThrow(id);
    if (!CommissionPackageLifecycle.canApproveStatus(current.status)) {
      throw new ConflictException(
        'Solo un paquete calculado puede pasar a aprobado',
      );
    }

    const commercialPeriod = {
      year: current.origin_year,
      month: current.origin_month,
    };
    const now = new Date();
    if (
      !CommissionPackageLifecycle.canApprove(
        current.status,
        now,
        commercialPeriod,
      )
    ) {
      const label =
        CommissionPackageLifecycle.approvalStartLabel(commercialPeriod);
      throw new ConflictException(
        `El paquete de comisiones de ${String(current.origin_month).padStart(2, '0')}/${current.origin_year} solo puede aprobarse a partir del 1 de ${label}, cuando el mes de origen está cerrado.`,
      );
    }

    const commissionPackage = await this.repo.updateCommissionPackage(id, {
      status: 'APPROVED',
      approved_at: new Date(),
      annulled_at: null,
    });
    return this.mapCommissionPackage(commissionPackage);
  }

  async updateCommissionPackageQualityBonus(
    command: UpdateCommissionPackageQualityBonusCommand,
  ): Promise<CommissionPackageSummary> {
    this.assertQualityBonusAmount(command.amount);
    const current = await this.findCommissionPackageOrThrow(command.packageId);
    if (!CommissionPackageLifecycle.canRegenerate(current.status)) {
      throw new ConflictException(
        'El bono de calidad solo puede editarse antes de aprobar o cerrar el paquete comisionable',
      );
    }

    const employees = this.extractCommercialEmployeesFromSnapshot(current);
    const employeeIndex = employees.findIndex(
      (employee) => employee.employee_profile_id === command.employeeProfileId,
    );
    if (employeeIndex === -1) {
      throw new NotFoundException(
        `Colaborador #${command.employeeProfileId} no existe en el paquete comisionable #${command.packageId}`,
      );
    }

    const updatedEmployees = employees.map((employee, index) => {
      const qualityBonus =
        index === employeeIndex ? command.amount : employee.quality_bonus;
      return this.withCommercialVariable({
        ...employee,
        quality_bonus: qualityBonus,
      });
    });
    const snapshot = this.withCommissionPackageEmployees(
      current.snapshot,
      updatedEmployees,
    );

    const commissionPackage = await this.repo.updateCommissionPackage(
      command.packageId,
      {
        point_bonus_total: this.sum(updatedEmployees, 'point_bonus'),
        sales_commission_total: this.sum(updatedEmployees, 'sales_commission'),
        commercial_variable_total: this.sum(
          updatedEmployees,
          'commercial_variable',
        ),
        snapshot,
      },
    );
    return this.mapCommissionPackage(commissionPackage);
  }

  async annulCommissionPackage(id: number): Promise<CommissionPackageSummary> {
    const current = await this.findCommissionPackageOrThrow(id);
    if (!CommissionPackageLifecycle.canAnnul(current.status)) {
      throw new ConflictException('Un paquete liquidado no puede anularse');
    }

    const commissionPackage = await this.repo.updateCommissionPackage(id, {
      status: 'ANNULLED',
      annulled_at: new Date(),
    });
    return this.mapCommissionPackage(commissionPackage);
  }

  async listHolidays(year: number): Promise<HolidayCalendarEntry[]> {
    this.assertYear(year);
    const holidays = await this.repo.findHolidaysByYear(year);
    return holidays.map((holiday) => this.mapHoliday(holiday));
  }

  async importHolidaysCsv(
    dto: ImportHolidaysCsvDto,
  ): Promise<ImportHolidaysResult> {
    this.assertYear(dto.year);
    const rows = this.parseHolidaysCsv(dto.csv, dto.year, dto.source_label);
    const existing = await this.repo.countHolidaysByYear(dto.year);

    await this.repo.replaceHolidaysForYear(dto.year, rows);

    return {
      year: dto.year,
      imported: rows.length,
      replaced: existing > 0,
    };
  }

  async getMonthlyCalendarSummary(
    year: number,
    month: number,
  ): Promise<MonthlyCalendarSummary> {
    this.assertPeriod(year, month);

    const { start: monthStart, end: nextMonthStart } = monthUtcRange(
      year,
      month,
    );
    const holidays = await this.repo.findHolidaysForCalendarSummary(
      monthStart,
      nextMonthStart,
    );

    const holidaysByDate = new Map(
      holidays.map((holiday) => [this.formatDateOnly(holiday.date), holiday]),
    );
    const laborDays: string[] = [];
    const sundays: string[] = [];
    const saturdaysExcluded: string[] = [];
    const paidWeekdayHolidays: HolidayCalendarEntry[] = [];
    const ignoredSaturdayHolidays: HolidayCalendarEntry[] = [];
    const payableNonWorkingDays = new Set<string>();

    for (
      let date = new Date(monthStart);
      date < nextMonthStart;
      date.setUTCDate(date.getUTCDate() + 1)
    ) {
      const dateKey = this.formatDateOnly(date);
      const dayOfWeek = date.getUTCDay();
      const holiday = holidaysByDate.get(dateKey);

      if (dayOfWeek === 0) {
        sundays.push(dateKey);
        payableNonWorkingDays.add(dateKey);
        continue;
      }

      if (dayOfWeek === 6) {
        saturdaysExcluded.push(dateKey);
        if (holiday) ignoredSaturdayHolidays.push(this.mapHoliday(holiday));
        continue;
      }

      if (holiday) {
        paidWeekdayHolidays.push(this.mapHoliday(holiday));
        payableNonWorkingDays.add(dateKey);
        continue;
      }

      laborDays.push(dateKey);
    }

    return {
      year,
      month,
      policy: {
        labor_days: 'MONDAY_TO_FRIDAY',
        saturdays: 'EXCLUDED',
        payable_non_working_days: 'SUNDAYS_AND_PAID_ACTIVE_WEEKDAY_HOLIDAYS',
      },
      labor_days_count: laborDays.length,
      sundays_count: sundays.length,
      saturdays_excluded_count: saturdaysExcluded.length,
      paid_weekday_holidays_count: paidWeekdayHolidays.length,
      ignored_saturday_holidays_count: ignoredSaturdayHolidays.length,
      payable_non_working_days_count: payableNonWorkingDays.size,
      labor_days: laborDays,
      sundays,
      saturdays_excluded: saturdaysExcluded,
      paid_weekday_holidays: paidWeekdayHolidays,
      ignored_saturday_holidays: ignoredSaturdayHolidays,
      payable_non_working_days: [...payableNonWorkingDays].sort(),
    };
  }

  async previewWeeklyRest(packageId: number): Promise<WeeklyRestPreview> {
    const commissionPackage =
      await this.findCommissionPackageOrThrow(packageId);
    if (commissionPackage.status === 'ANNULLED') {
      throw new ConflictException(
        'No se puede calcular semana corrida sobre un paquete anulado',
      );
    }

    const calendar = await this.getMonthlyCalendarSummary(
      commissionPackage.origin_year,
      commissionPackage.origin_month,
    );
    if (calendar.labor_days_count <= 0) {
      throw new ConflictException(
        'El periodo comercial no tiene días laborales para calcular semana corrida',
      );
    }

    const commercialEmployees =
      this.extractCommercialEmployeesFromSnapshot(commissionPackage);
    const employees = commercialEmployees.map((employee) => {
      const pointBonus = employee.point_bonus;
      const salesCommission = employee.sales_commission;
      const qualityBonus = employee.quality_bonus;
      const commercialVariable = pointBonus + salesCommission + qualityBonus;
      return {
        user_id: employee.user_id,
        employee_profile_id: employee.employee_profile_id,
        username: employee.username,
        full_name: employee.full_name,
        run: employee.run,
        point_bonus: pointBonus,
        sales_commission: salesCommission,
        quality_bonus: qualityBonus,
        commercial_variable: commercialVariable,
        weekly_rest: this.calculateWeeklyRestAmount(
          commercialVariable,
          calendar.labor_days_count,
          calendar.payable_non_working_days_count,
        ),
      };
    });

    return {
      package_id: commissionPackage.id,
      origin_year: commissionPackage.origin_year,
      origin_month: commissionPackage.origin_month,
      payment_year: commissionPackage.payment_year,
      payment_month: commissionPackage.payment_month,
      labor_days_count: calendar.labor_days_count,
      payable_non_working_days_count: calendar.payable_non_working_days_count,
      employees,
      totals: {
        point_bonus: this.sumWeeklyRest(employees, 'point_bonus'),
        sales_commission: this.sumWeeklyRest(employees, 'sales_commission'),
        quality_bonus: this.sumWeeklyRest(employees, 'quality_bonus'),
        commercial_variable: this.sumWeeklyRest(
          employees,
          'commercial_variable',
        ),
        weekly_rest: this.sumWeeklyRest(employees, 'weekly_rest'),
      },
    };
  }

  async previewMonthlyPayroll(
    year: number,
    month: number,
  ): Promise<MonthlyPayrollPreview> {
    return this.mapMonthlyPayrollPreview(
      await this.calculatePayrollPeriod({ year, month }),
    );
  }

  private async calculatePayrollPeriod(
    period: PayrollPeriod,
  ): Promise<PayrollCalculationResult> {
    const { year, month } = period;
    this.assertPeriod(year, month);

    const periodStart = monthUtcRange(year, month).start;

    const [profiles, packages, calendar, salaryHistoryRecords] =
      await Promise.all([
        this.repo.findActiveEmployeeProfiles(),
        this.repo.findCommissionPackagesForPayrollPeriod(year, month),
        this.getMonthlyCalendarSummary(year, month),
        this.repo.findSalaryHistoryEffectiveBefore(periodStart),
      ]);

    const salaryMap = this.buildSalaryHistoryMap(salaryHistoryRecords);

    if (calendar.labor_days_count <= 0) {
      throw new ConflictException(
        'El periodo de pago no tiene días laborales para calcular remuneraciones',
      );
    }

    const profilesWithoutSalary = profiles.filter((p) => !salaryMap.has(p.id));
    if (profilesWithoutSalary.length > 0) {
      const names = profilesWithoutSalary
        .map((p) => this.displayUser(p.user))
        .join(', ');
      throw new ConflictException(
        `Los siguientes colaboradores no tienen historial salarial vigente para ${year}/${String(month).padStart(2, '0')}: ${names}. Agrega una entrada de remuneración antes de generar la liquidación.`,
      );
    }

    const packageCalendars =
      await this.buildCommissionPackageCalendarMap(packages);
    const packageEmployeesByUser = this.groupPayrollCommissionEmployees(
      packages,
      packageCalendars,
    );

    const employees = profiles.map((profile) =>
      this.buildMonthlyPayrollEmployeePreview(
        profile,
        packageEmployeesByUser.get(profile.user_id) ?? [],
        salaryMap.get(profile.id)!,
      ),
    );

    return {
      year,
      month,
      policy: {
        commission_delay_months: 1,
        quality_bonus: 'COMMISSION_PACKAGE_MANUAL',
        vacation_bonus: 'MANUAL_PENDING',
        legal_discounts: 'MANUAL_PENDING',
      },
      packages: packages.map((commissionPackage) =>
        this.mapCommissionPackage(commissionPackage),
      ),
      labor_days_count: calendar.labor_days_count,
      payable_non_working_days_count: calendar.payable_non_working_days_count,
      employees,
      totals: {
        base_salary: this.sumPayroll(employees, 'base_salary'),
        fixed_gratification: this.sumPayroll(employees, 'fixed_gratification'),
        point_bonus: this.sumPayroll(employees, 'point_bonus'),
        sales_commission: this.sumPayroll(employees, 'sales_commission'),
        weekly_rest: this.sumPayroll(employees, 'weekly_rest'),
        quality_bonus: this.sumPayroll(employees, 'quality_bonus'),
        vacation_bonus: this.sumPayroll(employees, 'vacation_bonus'),
        taxable_gross: this.sumPayroll(employees, 'taxable_gross'),
        legal_discounts: this.sumPayroll(employees, 'legal_discounts'),
        net_payable_estimate: this.sumPayroll(
          employees,
          'net_payable_estimate',
        ),
      },
    };
  }

  private mapMonthlyPayrollPreview(
    result: PayrollCalculationResult,
  ): MonthlyPayrollPreview {
    return JSON.parse(JSON.stringify(result)) as MonthlyPayrollPreview;
  }

  async listPayrollRuns(): Promise<PayrollRunSummary[]> {
    const runs = await this.repo.findAllPayrollRuns();
    return runs.map((run) => this.mapPayrollRun(run));
  }

  generatePayrollRun(year: number, month: number): Promise<PayrollRunSummary> {
    return this.generatePayrollDraft({ payrollPeriod: { year, month } });
  }

  private async generatePayrollDraft(
    command: GeneratePayrollDraftCommand,
  ): Promise<PayrollRunSummary> {
    const { year, month } = command.payrollPeriod;
    this.assertPeriod(year, month);

    const previousPeriod = resolvePreviousPayrollPeriod(command.payrollPeriod);

    const [existing, anyRun, prevRun] = await Promise.all([
      this.repo.findPayrollRunByYearMonth(year, month),
      this.repo.findFirstActivePayrollRun(),
      this.repo.findPayrollRunByYearMonth(
        previousPeriod.year,
        previousPeriod.month,
      ),
    ]);

    if (
      !PayrollSequencePolicy.canGenerateAfterPreviousPeriod({
        hasAnyRun: Boolean(anyRun),
        previousRunStatus: prevRun?.status ?? null,
      })
    ) {
      const prevLabel = `${String(previousPeriod.month).padStart(2, '0')}/${previousPeriod.year}`;
      throw new ConflictException(
        `No se puede generar la liquidación de ${String(month).padStart(2, '0')}/${year} porque el período anterior (${prevLabel}) no existe o está anulado. Genera primero la liquidación de ${prevLabel}.`,
      );
    }

    const draftContext = {
      existingStatus: existing?.status ?? null,
      hasAnyRun: Boolean(anyRun),
      previousRunStatus: prevRun?.status ?? null,
      hasCommissionPackage: true,
    };
    const prevPeriodBlockReason =
      PayrollRunLifecycle.getGenerateDraftBlockReason(draftContext);

    if (prevPeriodBlockReason === 'EXISTING_RUN_LOCKED') {
      throw new ConflictException(
        'La liquidación ya está aprobada o pagada. Anula o genera un ajuste explícito antes de recalcular.',
      );
    }

    const existingPackage =
      await this.repo.findFirstUnannulledCommissionPackageForPayment(
        year,
        month,
      );
    const packageBlockReason = PayrollRunLifecycle.getGenerateDraftBlockReason({
      ...draftContext,
      hasCommissionPackage:
        PayrollCommissionEligibility.hasPayablePackage(existingPackage),
    });
    if (packageBlockReason === 'COMMISSION_PACKAGE_MISSING') {
      const label = `${String(month).padStart(2, '0')}/${year}`;
      throw new ConflictException(
        `Para generar el borrador de liquidación de ${label} primero debes generar el paquete de comisiones del mes anterior (N-1) que se liquidará en ${label}.`,
      );
    }

    const result = await this.calculatePayrollPeriod({ year, month });
    const data = this.buildPayrollRunData(result);
    const employeeResults = result.employees.map((employee) =>
      this.buildPayrollEmployeeCreateInput(employee),
    );

    return this.repo.runInTransaction(async (tx) => {
      if (existing) {
        await this.repo.deletePayrollEmployeeResultsByRun(existing.id, tx);
        const run = await this.repo.updatePayrollRunWithEmployees(
          existing.id,
          {
            ...data,
            status: 'DRAFT',
            approved_at: null,
            paid_at: null,
            annulled_at: null,
            employee_results: { create: employeeResults },
          },
          tx,
        );
        return this.mapPayrollRun(run);
      }

      const run = await this.repo.createPayrollRun(
        {
          year,
          month,
          ...data,
          employee_results: { create: employeeResults },
        },
        tx,
      );
      return this.mapPayrollRun(run);
    });
  }

  updatePayrollComponent(
    componentId: number,
    amount: number,
  ): Promise<PayrollRunSummary> {
    if (!Number.isInteger(amount) || amount < 0) {
      throw new BadRequestException(
        'El monto del componente debe ser un entero mayor o igual a cero',
      );
    }

    return this.repo.runInTransaction(async (tx) => {
      const component = await this.repo.findPayrollComponentWithContext(
        componentId,
        tx,
      );
      if (!component) {
        throw new NotFoundException(
          `Componente de liquidación #${componentId} no encontrado`,
        );
      }
      this.assertPayrollComponentEditable(component);

      await this.repo.updatePayrollComponent(
        componentId,
        { amount, source: 'manual' },
        tx,
      );
      await this.recalculatePayrollEmployeeResult(
        tx,
        component.payroll_employee_result_id,
      );
      return this.recalculatePayrollRun(
        tx,
        component.payroll_employee_result.payroll_run_id,
      );
    });
  }

  private assertPayrollComponentEditable(component: {
    editable: boolean;
    payroll_employee_result: {
      payroll_run: { status: payroll_run_status };
    };
  }): void {
    if (!component.editable) {
      throw new ConflictException('Este componente no es editable manualmente');
    }
    if (component.payroll_employee_result.payroll_run.status !== 'DRAFT') {
      throw new ConflictException(
        'Solo se pueden editar componentes de una liquidación en borrador',
      );
    }
  }

  async approvePayrollRun(id: number): Promise<PayrollRunSummary> {
    const current = await this.repo.findPayrollRunStatusYearMonth(id);
    if (!current) {
      throw new NotFoundException(`Liquidación #${id} no encontrada`);
    }
    if (!PayrollRunLifecycle.canApprove(current.status)) {
      throw new ConflictException(
        'Solo una liquidación en borrador o calculada puede aprobarse',
      );
    }

    // Para aprobar la liquidación, todos los paquetes N-1 deben estar aprobados.
    const unapprovedPackages =
      await this.repo.findUnapprovedCommissionPackagesForPayment(
        current.year,
        current.month,
        APPROVED_FOR_PAYROLL_COMMISSION_PACKAGE_STATUSES,
      );
    if (
      !PayrollRunLifecycle.canApprove(current.status, {
        pendingCommissionPackageCount: unapprovedPackages.length,
      })
    ) {
      const labels = unapprovedPackages
        .map(
          (p) => `${String(p.origin_month).padStart(2, '0')}/${p.origin_year}`,
        )
        .join(', ');
      throw new ConflictException(
        `Para aprobar la liquidación, los siguientes paquetes de comisiones deben estar aprobados primero: ${labels}.`,
      );
    }

    const run = await this.repo.updatePayrollRunStatus(id, {
      status: 'APPROVED',
      approved_at: new Date(),
      annulled_at: null,
    });
    return this.mapPayrollRun(run);
  }

  async annulPayrollRun(id: number): Promise<PayrollRunSummary> {
    const current = await this.repo.findPayrollRunStatus(id);
    if (!current) {
      throw new NotFoundException(`Liquidación #${id} no encontrada`);
    }
    if (!PayrollRunLifecycle.canAnnul(current.status)) {
      throw new ConflictException('Una liquidación pagada no puede anularse');
    }

    const run = await this.repo.updatePayrollRunStatus(id, {
      status: 'ANNULLED',
      annulled_at: new Date(),
    });
    return this.mapPayrollRun(run);
  }

  async listVacationPeriods(
    year: number,
    month: number,
  ): Promise<VacationPeriodSummary[]> {
    this.assertPeriod(year, month);
    const { start: monthStart, end: nextMonthStart } = monthUtcRange(
      year,
      month,
    );
    const periods = await this.repo.findVacationPeriodsInMonth(
      monthStart,
      nextMonthStart,
    );
    return periods.map((period) => this.mapVacationPeriod(period));
  }

  async createVacationPeriod(
    dto: CreateVacationPeriodDto,
  ): Promise<VacationPeriodSummary> {
    const profile = await this.repo.findEmployeeProfileIdAndUserId(dto.user_id);
    if (!profile) {
      throw new NotFoundException(
        `Perfil laboral de usuario #${dto.user_id} no encontrado`,
      );
    }

    const startDate = this.parseDateOnlyAnyYear(dto.start_date, 'inicio');
    const endDate = this.parseDateOnlyAnyYear(dto.end_date, 'fin');
    if (endDate < startDate) {
      throw new BadRequestException(
        'La fecha fin de vacaciones no puede ser menor que la fecha inicio',
      );
    }

    const period = await this.repo.createVacationPeriod({
      employee_profile_id: profile.id,
      user_id: profile.user_id,
      start_date: startDate,
      end_date: endDate,
      notes: this.normalizeText(dto.notes) ?? null,
    });
    return this.mapVacationPeriod(period);
  }

  async annulVacationPeriod(id: number): Promise<VacationPeriodSummary> {
    const current = await this.repo.findVacationPeriodById(id);
    if (!current) {
      throw new NotFoundException(`Periodo de vacaciones #${id} no encontrado`);
    }

    const period = await this.repo.updateVacationPeriodStatus(id, 'ANNULLED');
    return this.mapVacationPeriod(period);
  }

  applyVacationBonus(
    payrollRunId: number,
    dto: ApplyVacationBonusDto,
  ): Promise<PayrollRunSummary> {
    return this.repo.runInTransaction(async (tx) => {
      const run = await this.repo.findPayrollRunFull(payrollRunId, tx);
      if (!run) {
        throw new NotFoundException(
          `Liquidación #${payrollRunId} no encontrada`,
        );
      }
      if (run.status !== 'DRAFT') {
        throw new ConflictException(
          'Solo se puede aplicar bono vacaciones en liquidaciones en borrador',
        );
      }

      const employee = await this.repo.findPayrollEmployeeResultWithComponents(
        dto.payroll_employee_result_id,
        tx,
      );
      if (!employee || employee.payroll_run_id !== payrollRunId) {
        throw new NotFoundException(
          `Resultado de colaborador #${dto.payroll_employee_result_id} no encontrado en la liquidación`,
        );
      }

      const vacationComponent = employee.components.find(
        (component) => component.type === 'VACATION_BONUS',
      );
      if (!vacationComponent) {
        throw new ConflictException(
          'La liquidación no contiene componente de bono vacaciones',
        );
      }

      const calculation =
        dto.manual_amount !== undefined
          ? { amount: dto.manual_amount, metadata: { mode: 'manual' } }
          : await this.calculateVacationBonusForEmployee(tx, run, employee);

      await this.repo.updatePayrollComponent(
        vacationComponent.id,
        {
          amount: calculation.amount,
          source: dto.manual_amount !== undefined ? 'manual' : 'calculated',
          metadata: calculation.metadata,
        },
        tx,
      );
      await this.recalculatePayrollEmployeeResult(tx, employee.id);
      return this.recalculatePayrollRun(tx, payrollRunId);
    });
  }

  applyLegalDeductions(
    payrollRunId: number,
    dto: ApplyLegalDeductionsDto,
  ): Promise<PayrollRunSummary> {
    return this.repo.runInTransaction(async (tx) => {
      const run = await this.repo.findPayrollRunFull(payrollRunId, tx);
      if (!run) {
        throw new NotFoundException(
          `Liquidación #${payrollRunId} no encontrada`,
        );
      }
      if (run.status !== 'DRAFT') {
        throw new ConflictException(
          'Solo se pueden aplicar descuentos legales en liquidaciones en borrador',
        );
      }

      const employee = await this.repo.findPayrollEmployeeResultWithComponents(
        dto.payroll_employee_result_id,
        tx,
      );
      if (!employee || employee.payroll_run_id !== payrollRunId) {
        throw new NotFoundException(
          `Resultado de colaborador #${dto.payroll_employee_result_id} no encontrado en la liquidación`,
        );
      }

      const legalDiscountComponent = employee.components.find(
        (component) => component.type === 'LEGAL_DISCOUNT',
      );
      if (!legalDiscountComponent) {
        throw new ConflictException(
          'La liquidación no contiene componente de descuentos legales',
        );
      }

      const profile = await this.repo.findEmployeeProfileById(
        employee.employee_profile_id,
        tx,
      );
      if (!profile) {
        throw new NotFoundException(
          `Perfil laboral #${employee.employee_profile_id} no encontrado`,
        );
      }

      const calculation = await this.calculateLegalDeductionsForEmployee(
        tx,
        run.year,
        run.month,
        employee.taxable_gross,
        profile,
      );

      await this.repo.updatePayrollComponent(
        legalDiscountComponent.id,
        {
          amount: calculation.amount,
          source: 'calculated',
          metadata: calculation.metadata,
        },
        tx,
      );
      await this.recalculatePayrollEmployeeResult(tx, employee.id);
      return this.recalculatePayrollRun(tx, payrollRunId);
    });
  }

  private toProfileData(
    dto: UpsertEmployeeProfileDto & { user_id: number },
  ): Prisma.employee_profileUncheckedCreateInput {
    return {
      user_id: dto.user_id,
      status: dto.status,
      role_type: dto.role_type,
      supervisor_user_id: dto.supervisor_user_id ?? null,
      hire_date: dto.hire_date ? parseDateOnlyToUtcDate(dto.hire_date) : null,
      contract_type: dto.contract_type,
      payment_modality: dto.payment_modality,
      weekly_hours: dto.weekly_hours,
      base_salary: dto.base_salary,
      fixed_gratification: dto.fixed_gratification,
      health_provider: this.normalizeText(dto.health_provider),
      pension_provider: this.normalizeText(dto.pension_provider),
      compensation_fund: this.normalizeText(dto.compensation_fund),
      unemployment_insurance: this.normalizeText(dto.unemployment_insurance),
      mutual_provider: this.normalizeText(dto.mutual_provider),
    };
  }

  private normalizeText(
    value: string | null | undefined,
  ): string | null | undefined {
    if (value === undefined) return undefined;
    const trimmed = value?.trim() ?? '';
    return trimmed ? trimmed : null;
  }

  private toLegalDeductionRuleData(
    dto: Partial<CreateLegalDeductionRuleDto>,
  ): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.provider_name !== undefined) {
      data.provider_name = dto.provider_name.trim();
    }
    if (dto.label !== undefined) data.label = dto.label.trim();
    if (dto.percentage !== undefined) data.percentage = dto.percentage;
    if (dto.fixed_amount !== undefined) data.fixed_amount = dto.fixed_amount;
    if (dto.taxable_base !== undefined) {
      data.taxable_base = dto.taxable_base.trim() || 'TAXABLE_GROSS';
    }
    if (dto.effective_from !== undefined) {
      data.effective_from = this.parseDateOnlyAnyYear(
        dto.effective_from,
        'vigencia desde',
      );
    }
    if (dto.effective_to !== undefined) {
      data.effective_to = dto.effective_to
        ? this.parseDateOnlyAnyYear(dto.effective_to, 'vigencia hasta')
        : null;
    }
    if (dto.active !== undefined) data.active = dto.active;
    return data;
  }

  private async assertLegalDeductionRuleExists(id: number): Promise<void> {
    const rule = await this.repo.findLegalDeductionRuleById(id);
    if (!rule) {
      throw new NotFoundException(
        `Regla de descuento legal #${id} no encontrada`,
      );
    }
  }

  private async calculateLegalDeductionsForEmployee(
    tx: Prisma.TransactionClient,
    year: number,
    month: number,
    taxableGross: number,
    profile: LegalDeductionEmployeeProfile,
  ): Promise<LegalDeductionCalculation> {
    const periodDate = new Date(Date.UTC(year, month - 1, 1));
    const rules = await this.repo.findApplicableLegalDeductionRules(
      periodDate,
      tx,
    );

    const components: LegalDeductionComponent[] = [];
    components.push({
      type: 'AFP_BASE',
      provider: profile.pension_provider,
      percentage: 10,
      amount: this.calculatePercentageAmount(taxableGross, 10),
      rule_id: null,
      note: 'Cotización obligatoria fondo de pensiones',
    });

    const afpRule = this.findLegalRule(rules, 'AFP', profile.pension_provider);
    if (afpRule) {
      components.push({
        type: 'AFP_COMMISSION',
        provider: profile.pension_provider,
        percentage: Number(afpRule.percentage),
        amount:
          this.calculatePercentageAmount(
            taxableGross,
            Number(afpRule.percentage),
          ) + afpRule.fixed_amount,
        rule_id: afpRule.id,
        note: 'Comisión variable AFP parametrizada',
      });
    }

    const healthRule = this.findLegalRule(
      rules,
      'HEALTH',
      profile.health_provider,
    );
    const minimumHealth = this.calculatePercentageAmount(taxableGross, 7);
    const healthAmount = healthRule
      ? Math.max(
          minimumHealth,
          this.calculatePercentageAmount(
            taxableGross,
            Number(healthRule.percentage),
          ) + healthRule.fixed_amount,
        )
      : minimumHealth;
    components.push({
      type: 'HEALTH',
      provider: profile.health_provider,
      percentage: healthRule ? Number(healthRule.percentage) : 7,
      amount: healthAmount,
      rule_id: healthRule?.id ?? null,
      note: healthRule?.fixed_amount
        ? 'Se aplica el mayor valor entre 7% y plan configurado'
        : 'Mínimo legal de salud',
    });

    if ((profile.contract_type ?? 'INDEFINITE') === 'INDEFINITE') {
      const unemploymentRule = this.findLegalRule(
        rules,
        'UNEMPLOYMENT',
        profile.unemployment_insurance,
      );
      const percentage = unemploymentRule
        ? Number(unemploymentRule.percentage)
        : 0.6;
      components.push({
        type: 'UNEMPLOYMENT',
        provider: profile.unemployment_insurance,
        percentage,
        amount:
          this.calculatePercentageAmount(taxableGross, percentage) +
          (unemploymentRule?.fixed_amount ?? 0),
        rule_id: unemploymentRule?.id ?? null,
        note: 'Aporte trabajador contrato indefinido',
      });
    }

    const amount = components.reduce(
      (total, component) => total + component.amount,
      0,
    );
    return {
      amount,
      metadata: {
        mode: 'calculated',
        taxable_gross: taxableGross,
        period: { year, month },
        components,
        pending: ['SECOND_CATEGORY_TAX'],
      },
    };
  }

  private findLegalRule(
    rules: LegalDeductionRuleRow[],
    type: LegalDeductionRuleRow['type'],
    provider: string | null,
  ): LegalDeductionRuleRow | undefined {
    const normalizedProvider = this.normalizeProvider(provider);
    if (!normalizedProvider) return undefined;
    return rules.find(
      (rule) =>
        rule.type === type &&
        this.normalizeProvider(rule.provider_name) === normalizedProvider,
    );
  }

  private normalizeProvider(value: string | null | undefined): string {
    return (value ?? '').trim().toLowerCase();
  }

  private calculatePercentageAmount(base: number, percentage: number): number {
    return Math.round((base * percentage) / 100);
  }

  private mapPointTier(tier: commission_point_tier): CommissionPointTier {
    return {
      id: tier.id,
      label: tier.label,
      min_points: Number(tier.min_points),
      max_points: tier.max_points !== null ? Number(tier.max_points) : null,
      bonus_amount: tier.bonus_amount,
      active: tier.active,
      created_at: tier.created_at,
      updated_at: tier.updated_at,
    };
  }

  private mapLegalDeductionRule(
    rule: LegalDeductionRuleRow,
  ): LegalDeductionRule {
    return {
      id: rule.id,
      type: rule.type,
      provider_name: rule.provider_name,
      label: rule.label,
      percentage: Number(rule.percentage),
      fixed_amount: rule.fixed_amount,
      taxable_base: rule.taxable_base,
      effective_from: this.formatDateOnly(rule.effective_from),
      effective_to: rule.effective_to
        ? this.formatDateOnly(rule.effective_to)
        : null,
      active: rule.active,
      created_at: rule.created_at,
      updated_at: rule.updated_at,
    };
  }

  private mapCommissionPackage(
    commissionPackage: commission_package,
  ): CommissionPackageSummary {
    return {
      id: commissionPackage.id,
      origin_year: commissionPackage.origin_year,
      origin_month: commissionPackage.origin_month,
      payment_year: commissionPackage.payment_year,
      payment_month: commissionPackage.payment_month,
      status: commissionPackage.status,
      employee_count: commissionPackage.employee_count,
      sales_count: commissionPackage.sales_count,
      total_points: Number(commissionPackage.total_points),
      commissionable_points: Number(commissionPackage.commissionable_points),
      point_bonus_total: commissionPackage.point_bonus_total,
      sales_commission_total: commissionPackage.sales_commission_total,
      quality_bonus_total:
        this.sumCommissionPackageQualityBonus(commissionPackage),
      commercial_variable_total: commissionPackage.commercial_variable_total,
      calculated_at: commissionPackage.calculated_at,
      approved_at: commissionPackage.approved_at,
      annulled_at: commissionPackage.annulled_at,
      created_at: commissionPackage.created_at,
      updated_at: commissionPackage.updated_at,
    };
  }

  private mapHoliday(holiday: holiday_calendar): HolidayCalendarEntry {
    return {
      id: holiday.id,
      date: this.formatDateOnly(holiday.date),
      year: holiday.year,
      name: holiday.name,
      type: holiday.type,
      paid: holiday.paid,
      active: holiday.active,
      source_label: holiday.source_label,
      created_at: holiday.created_at,
      updated_at: holiday.updated_at,
    };
  }

  private mapVacationPeriod(period: VacationPeriodRow): VacationPeriodSummary {
    return {
      id: period.id,
      employee_profile_id: period.employee_profile_id,
      user_id: period.user_id,
      start_date: this.formatDateOnly(period.start_date),
      end_date: this.formatDateOnly(period.end_date),
      status: period.status,
      notes: period.notes,
      created_at: period.created_at,
      updated_at: period.updated_at,
    };
  }

  private extractCommercialEmployeesFromSnapshot(
    commissionPackage: commission_package,
  ): CommercialEmployeePreview[] {
    const snapshot = commissionPackage.snapshot as {
      preview?: { employees?: unknown };
    };
    const employees = snapshot.preview?.employees;
    if (!Array.isArray(employees)) {
      throw new ConflictException(
        'El paquete comisionable no contiene snapshot comercial válido',
      );
    }
    return employees.map((employee, index) =>
      this.assertCommercialSnapshotEmployee(employee, index + 1),
    );
  }

  private assertCommercialSnapshotEmployee(
    employee: unknown,
    row: number,
  ): CommercialEmployeePreview {
    if (!employee || typeof employee !== 'object') {
      throw new ConflictException(
        `Empleado #${row} del snapshot comercial inválido`,
      );
    }
    const candidate = employee as Partial<CommercialEmployeePreview>;
    const requiredNumbers: (keyof CommercialEmployeePreview)[] = [
      'user_id',
      'employee_profile_id',
      'point_bonus',
      'sales_commission',
    ];
    for (const key of requiredNumbers) {
      if (typeof candidate[key] !== 'number') {
        throw new ConflictException(
          `Empleado #${row} del snapshot no contiene ${String(key)} numérico`,
        );
      }
    }
    if (
      typeof candidate.username !== 'string' ||
      typeof candidate.full_name !== 'string'
    ) {
      throw new ConflictException(
        `Empleado #${row} del snapshot no contiene identidad válida`,
      );
    }
    return this.withCommercialVariable({
      ...(candidate as CommercialEmployeePreview),
      quality_bonus: this.readQualityBonus(candidate.quality_bonus),
    });
  }

  private assertQualityBonusAmount(
    amount: number,
  ): asserts amount is QualityBonusAmount {
    if (!QUALITY_BONUS_OPTIONS.includes(amount as QualityBonusAmount)) {
      throw new BadRequestException(
        `El bono de calidad debe ser uno de: ${QUALITY_BONUS_OPTIONS.join(', ')}`,
      );
    }
  }

  private readQualityBonus(value: unknown): QualityBonusAmount {
    const amount = typeof value === 'number' ? value : 0;
    this.assertQualityBonusAmount(amount);
    return amount;
  }

  private withCommercialVariable(
    employee: CommercialEmployeePreview,
  ): CommercialEmployeePreview {
    return {
      ...employee,
      commercial_variable:
        employee.point_bonus +
        employee.sales_commission +
        employee.quality_bonus,
    };
  }

  private withCommissionPackageEmployees(
    snapshot: Prisma.JsonValue,
    employees: CommercialEmployeePreview[],
  ): Prisma.InputJsonValue {
    const current = JSON.parse(JSON.stringify(snapshot)) as {
      rules?: Prisma.InputJsonObject;
      preview?: Prisma.InputJsonObject;
    };
    const nextSnapshot: Prisma.InputJsonObject = {
      ...current,
      rules: {
        ...(typeof current.rules === 'object' && current.rules !== null
          ? current.rules
          : {}),
        quality_bonus_options: [...QUALITY_BONUS_OPTIONS],
        weekly_rest_base: 'point_bonus + sales_commission + quality_bonus',
      },
      preview: {
        ...(current.preview ?? {}),
        totals: {
          point_bonus: this.sum(employees, 'point_bonus'),
          sales_commission: this.sum(employees, 'sales_commission'),
          quality_bonus: this.sum(employees, 'quality_bonus'),
          commercial_variable: this.sum(employees, 'commercial_variable'),
          sales_count: this.sum(employees, 'sales_count'),
        },
        employees: JSON.parse(JSON.stringify(employees)) as Prisma.JsonValue,
      },
    };
    return nextSnapshot;
  }

  private sumCommissionPackageQualityBonus(
    commissionPackage: commission_package,
  ): number {
    try {
      return this.extractCommercialEmployeesFromSnapshot(
        commissionPackage,
      ).reduce((sum, employee) => sum + employee.quality_bonus, 0);
    } catch {
      return 0;
    }
  }

  private calculateWeeklyRestAmount(
    commercialVariable: number,
    laborDays: number,
    payableNonWorkingDays: number,
  ): number {
    if (commercialVariable <= 0 || payableNonWorkingDays <= 0) return 0;
    return Math.round((commercialVariable / laborDays) * payableNonWorkingDays);
  }

  private async calculateVacationBonusForEmployee(
    tx: Prisma.TransactionClient,
    run: { year: number; month: number },
    employee: { user_id: number; employee_profile_id: number },
  ): Promise<{ amount: number; metadata: Prisma.InputJsonValue }> {
    const vacationDays = await this.countVacationBusinessDaysInMonth(
      tx,
      employee.user_id,
      run.year,
      run.month,
    );
    if (vacationDays <= 0) {
      return {
        amount: 0,
        metadata: {
          mode: 'calculated',
          vacation_business_days: 0,
          average_last_three_packages: 0,
        },
      };
    }

    const packages = await this.repo.findRecentApprovedCommissionPackages(
      run.year,
      tx,
    );
    const previousPackages = packages
      .filter(
        (commissionPackage) =>
          commissionPackage.payment_year < run.year ||
          (commissionPackage.payment_year === run.year &&
            commissionPackage.payment_month < run.month),
      )
      .slice(0, 3);
    const baseAmounts = previousPackages.map((commissionPackage) =>
      this.extractEmployeeCommissionBase(commissionPackage, employee.user_id),
    );
    const paddedBaseAmounts = [
      ...baseAmounts,
      ...Array(Math.max(0, 3 - baseAmounts.length)).fill(0),
    ].slice(0, 3);
    const average =
      paddedBaseAmounts.reduce((acc, amount) => acc + amount, 0) / 3;
    const dailyAmount = average / 30;
    const amount = Math.round(dailyAmount * vacationDays);

    return {
      amount,
      metadata: {
        mode: 'calculated',
        vacation_business_days: vacationDays,
        package_ids: previousPackages.map(
          (commissionPackage) => commissionPackage.id,
        ),
        base_amounts: paddedBaseAmounts,
        average_last_three_packages: Math.round(average),
        daily_amount: Math.round(dailyAmount),
      },
    };
  }

  private extractEmployeeCommissionBase(
    commissionPackage: commission_package,
    userId: number,
  ): number {
    const employees =
      this.extractCommercialEmployeesFromSnapshot(commissionPackage);
    const employee = employees.find((item) => item.user_id === userId);
    if (!employee) return 0;
    return employee.point_bonus + employee.sales_commission;
  }

  private async countVacationBusinessDaysInMonth(
    tx: Prisma.TransactionClient,
    userId: number,
    year: number,
    month: number,
  ): Promise<number> {
    const { start: monthStart, end: nextMonthStart } = monthUtcRange(
      year,
      month,
    );
    const [periods, holidays] = await Promise.all([
      this.repo.findActiveVacationPeriodsInRange(
        userId,
        monthStart,
        nextMonthStart,
        tx,
      ),
      this.repo.findHolidayDatesBetween(monthStart, nextMonthStart, tx),
    ]);
    if (periods.length === 0) return 0;

    const holidayDates = new Set(
      holidays.map((holiday) => this.formatDateOnly(holiday.date)),
    );
    const vacationDates = new Set<string>();

    for (const period of periods) {
      const start =
        period.start_date > monthStart ? period.start_date : monthStart;
      const end =
        period.end_date < new Date(nextMonthStart.getTime() - 1)
          ? period.end_date
          : new Date(Date.UTC(year, month, 0));

      for (
        let date = new Date(start);
        date <= end;
        date.setUTCDate(date.getUTCDate() + 1)
      ) {
        const day = date.getUTCDay();
        const dateKey = this.formatDateOnly(date);
        if (day === 0 || day === 6 || holidayDates.has(dateKey)) continue;
        vacationDates.add(dateKey);
      }
    }

    return vacationDates.size;
  }

  private sumWeeklyRest<K extends keyof WeeklyRestEmployeePreview>(
    employees: WeeklyRestEmployeePreview[],
    key: K,
  ): number {
    return employees.reduce((acc, employee) => {
      const value = employee[key];
      return typeof value === 'number' ? acc + value : acc;
    }, 0);
  }

  private async buildCommissionPackageCalendarMap(
    packages: commission_package[],
  ): Promise<
    Map<
      number,
      Pick<
        MonthlyCalendarSummary,
        'labor_days_count' | 'payable_non_working_days_count'
      >
    >
  > {
    const calendarByPeriod = new Map<string, MonthlyCalendarSummary>();
    for (const commissionPackage of packages) {
      const periodKey = `${commissionPackage.origin_year}-${commissionPackage.origin_month}`;
      if (!calendarByPeriod.has(periodKey)) {
        calendarByPeriod.set(
          periodKey,
          await this.getMonthlyCalendarSummary(
            commissionPackage.origin_year,
            commissionPackage.origin_month,
          ),
        );
      }
    }

    const calendarByPackage = new Map<
      number,
      Pick<
        MonthlyCalendarSummary,
        'labor_days_count' | 'payable_non_working_days_count'
      >
    >();
    for (const commissionPackage of packages) {
      const periodKey = `${commissionPackage.origin_year}-${commissionPackage.origin_month}`;
      const calendar = calendarByPeriod.get(periodKey);
      if (!calendar || calendar.labor_days_count <= 0) {
        throw new ConflictException(
          `El periodo comercial ${String(commissionPackage.origin_month).padStart(2, '0')}/${commissionPackage.origin_year} no tiene días laborales para calcular semana corrida`,
        );
      }
      calendarByPackage.set(commissionPackage.id, calendar);
    }

    return calendarByPackage;
  }

  private groupPayrollCommissionEmployees(
    packages: commission_package[],
    packageCalendars: Map<
      number,
      Pick<
        MonthlyCalendarSummary,
        'labor_days_count' | 'payable_non_working_days_count'
      >
    >,
  ): Map<number, (WeeklyRestEmployeePreview & { package_id: number })[]> {
    const grouped = new Map<
      number,
      (WeeklyRestEmployeePreview & { package_id: number })[]
    >();

    for (const commissionPackage of packages) {
      const calendar = packageCalendars.get(commissionPackage.id);
      if (!calendar) {
        throw new ConflictException(
          `No existe calendario remuneracional para el paquete comisionable #${commissionPackage.id}`,
        );
      }
      const employees =
        this.extractCommercialEmployeesFromSnapshot(commissionPackage);
      for (const employee of employees) {
        const pointBonus = employee.point_bonus;
        const salesCommission = employee.sales_commission;
        const qualityBonus = employee.quality_bonus;
        const commercialVariable = pointBonus + salesCommission + qualityBonus;
        const current = grouped.get(employee.user_id) ?? [];
        current.push({
          user_id: employee.user_id,
          employee_profile_id: employee.employee_profile_id,
          username: employee.username,
          full_name: employee.full_name,
          run: employee.run,
          point_bonus: pointBonus,
          sales_commission: salesCommission,
          quality_bonus: qualityBonus,
          commercial_variable: commercialVariable,
          weekly_rest: this.calculateWeeklyRestAmount(
            commercialVariable,
            calendar.labor_days_count,
            calendar.payable_non_working_days_count,
          ),
          package_id: commissionPackage.id,
        });
        grouped.set(employee.user_id, current);
      }
    }

    return grouped;
  }

  private buildSalaryHistoryMap(
    records: {
      employee_profile_id: number;
      base_salary: number;
      fixed_gratification: number;
    }[],
  ): Map<number, { base_salary: number; fixed_gratification: number }> {
    const map = new Map<
      number,
      { base_salary: number; fixed_gratification: number }
    >();
    for (const r of records) {
      if (!map.has(r.employee_profile_id)) {
        map.set(r.employee_profile_id, {
          base_salary: r.base_salary,
          fixed_gratification: r.fixed_gratification,
        });
      }
    }
    return map;
  }

  private buildMonthlyPayrollEmployeePreview(
    profile: EmployeeProfile,
    commissionRows: (WeeklyRestEmployeePreview & { package_id: number })[],
    salaryRecord: { base_salary: number; fixed_gratification: number },
  ): MonthlyPayrollEmployeePreview {
    const baseSalary = salaryRecord.base_salary;
    const fixedGratification = salaryRecord.fixed_gratification;
    const pointBonus = this.sumWeeklyRest(commissionRows, 'point_bonus');
    const salesCommission = this.sumWeeklyRest(
      commissionRows,
      'sales_commission',
    );
    const qualityBonus = this.sumWeeklyRest(commissionRows, 'quality_bonus');
    const weeklyRest = this.sumWeeklyRest(commissionRows, 'weekly_rest');
    const vacationBonus = 0;
    const legalDiscounts = 0;
    const taxableGross =
      baseSalary +
      fixedGratification +
      pointBonus +
      salesCommission +
      weeklyRest +
      qualityBonus +
      vacationBonus;

    return {
      user_id: profile.user_id,
      employee_profile_id: profile.id,
      username: profile.user.username,
      full_name: this.displayUser(profile.user),
      run: profile.user.run,
      base_salary: baseSalary,
      fixed_gratification: fixedGratification,
      point_bonus: pointBonus,
      sales_commission: salesCommission,
      weekly_rest: weeklyRest,
      quality_bonus: qualityBonus,
      vacation_bonus: vacationBonus,
      taxable_gross: taxableGross,
      legal_discounts: legalDiscounts,
      net_payable_estimate: taxableGross - legalDiscounts,
      package_ids: commissionRows.map((row) => row.package_id),
      warnings: this.buildPayrollWarnings(commissionRows),
    };
  }

  private buildPayrollWarnings(
    commissionRows: (WeeklyRestEmployeePreview & { package_id: number })[],
  ): string[] {
    const warnings = [
      'Bono vacaciones pendiente de regla definitiva.',
      'Descuentos legales pendientes de parametrización.',
    ];
    if (commissionRows.length === 0) {
      warnings.push('No hay paquete comisionable pagable para este mes.');
    }
    return warnings;
  }

  private sumPayroll<K extends keyof MonthlyPayrollEmployeePreview>(
    employees: MonthlyPayrollEmployeePreview[],
    key: K,
  ): number {
    return employees.reduce((acc, employee) => {
      const value = employee[key];
      return typeof value === 'number' ? acc + value : acc;
    }, 0);
  }

  private buildPayrollRunData(
    result: PayrollCalculationResult,
  ): Omit<Prisma.payroll_runUncheckedCreateInput, 'year' | 'month'> {
    return {
      status: 'DRAFT',
      employee_count: result.employees.length,
      package_count: result.packages.length,
      labor_days_count: result.labor_days_count,
      payable_non_working_days_count: result.payable_non_working_days_count,
      base_salary_total: result.totals.base_salary,
      fixed_gratification_total: result.totals.fixed_gratification,
      point_bonus_total: result.totals.point_bonus,
      sales_commission_total: result.totals.sales_commission,
      weekly_rest_total: result.totals.weekly_rest,
      quality_bonus_total: result.totals.quality_bonus,
      vacation_bonus_total: result.totals.vacation_bonus,
      taxable_gross_total: result.totals.taxable_gross,
      legal_discounts_total: result.totals.legal_discounts,
      net_payable_total: result.totals.net_payable_estimate,
      package_ids: result.packages.map(
        (commissionPackage) => commissionPackage.id,
      ),
      snapshot: this.buildPayrollRunSnapshot(result),
      calculated_at: new Date(),
    };
  }

  private buildPayrollEmployeeCreateInput(
    employee: MonthlyPayrollEmployeePreview,
  ): Prisma.payroll_employee_resultUncheckedCreateWithoutPayroll_runInput {
    return {
      employee_profile_id: employee.employee_profile_id,
      user_id: employee.user_id,
      username: employee.username,
      full_name: employee.full_name,
      run: employee.run,
      base_salary: employee.base_salary,
      fixed_gratification: employee.fixed_gratification,
      point_bonus: employee.point_bonus,
      sales_commission: employee.sales_commission,
      weekly_rest: employee.weekly_rest,
      quality_bonus: employee.quality_bonus,
      vacation_bonus: employee.vacation_bonus,
      taxable_gross: employee.taxable_gross,
      legal_discounts: employee.legal_discounts,
      net_payable_estimate: employee.net_payable_estimate,
      package_ids: employee.package_ids,
      warnings: employee.warnings,
      snapshot: JSON.parse(JSON.stringify(employee)) as Prisma.InputJsonValue,
      components: {
        create: this.buildPayrollComponents(employee),
      },
    };
  }

  private buildPayrollComponents(
    employee: MonthlyPayrollEmployeePreview,
  ): Prisma.payroll_componentUncheckedCreateWithoutPayroll_employee_resultInput[] {
    return [
      this.buildPayrollComponent(
        'BASE_SALARY',
        'Sueldo base',
        employee.base_salary,
        true,
        false,
        'employee_profile',
      ),
      this.buildPayrollComponent(
        'FIXED_GRATIFICATION',
        'Gratificación fija',
        employee.fixed_gratification,
        true,
        false,
        'employee_profile',
      ),
      this.buildPayrollComponent(
        'POINT_BONUS',
        'Bono móvil por puntos',
        employee.point_bonus,
        true,
        false,
        'commission_package',
      ),
      this.buildPayrollComponent(
        'SALES_COMMISSION',
        'Comisión ventas',
        employee.sales_commission,
        true,
        false,
        'commission_package',
      ),
      this.buildPayrollComponent(
        'WEEKLY_REST',
        'Semana corrida',
        employee.weekly_rest,
        true,
        false,
        'holiday_calendar',
      ),
      this.buildPayrollComponent(
        'QUALITY_BONUS',
        'Bono calidad',
        employee.quality_bonus,
        true,
        false,
        'commission_package',
      ),
      this.buildPayrollComponent(
        'VACATION_BONUS',
        'Bono vacaciones',
        employee.vacation_bonus,
        true,
        true,
        'manual_pending',
      ),
      this.buildPayrollComponent(
        'LEGAL_DISCOUNT',
        'Descuentos legales',
        employee.legal_discounts,
        false,
        true,
        'manual_pending',
      ),
    ];
  }

  private buildPayrollComponent(
    type: payroll_component_type,
    label: string,
    amount: number,
    taxable: boolean,
    editable: boolean,
    source: string,
  ): Prisma.payroll_componentUncheckedCreateWithoutPayroll_employee_resultInput {
    return {
      type,
      label,
      amount,
      taxable,
      editable,
      source,
      metadata: {},
    };
  }

  private buildPayrollRunSnapshot(
    result: PayrollCalculationResult,
  ): Prisma.InputJsonValue {
    return {
      generated_at: new Date().toISOString(),
      rules: {
        source: 'payroll-preview',
        status: 'DRAFT',
        manual_components: ['VACATION_BONUS', 'LEGAL_DISCOUNT'],
      },
      preview: this.mapMonthlyPayrollPreview(result),
    };
  }

  private mapPayrollRun(run: PayrollRunWithDetails): PayrollRunSummary {
    return {
      id: run.id,
      year: run.year,
      month: run.month,
      status: run.status,
      employee_count: run.employee_count,
      package_count: run.package_count,
      labor_days_count: run.labor_days_count,
      payable_non_working_days_count: run.payable_non_working_days_count,
      base_salary_total: run.base_salary_total,
      fixed_gratification_total: run.fixed_gratification_total,
      point_bonus_total: run.point_bonus_total,
      sales_commission_total: run.sales_commission_total,
      weekly_rest_total: run.weekly_rest_total,
      quality_bonus_total: run.quality_bonus_total,
      vacation_bonus_total: run.vacation_bonus_total,
      taxable_gross_total: run.taxable_gross_total,
      legal_discounts_total: run.legal_discounts_total,
      net_payable_total: run.net_payable_total,
      package_ids: run.package_ids,
      calculated_at: run.calculated_at,
      approved_at: run.approved_at,
      paid_at: run.paid_at,
      annulled_at: run.annulled_at,
      created_at: run.created_at,
      updated_at: run.updated_at,
      employee_results: run.employee_results.map((employee) => ({
        id: employee.id,
        employee_profile_id: employee.employee_profile_id,
        user_id: employee.user_id,
        username: employee.username,
        full_name: employee.full_name,
        run: employee.run,
        base_salary: employee.base_salary,
        fixed_gratification: employee.fixed_gratification,
        point_bonus: employee.point_bonus,
        sales_commission: employee.sales_commission,
        weekly_rest: employee.weekly_rest,
        quality_bonus: employee.quality_bonus,
        vacation_bonus: employee.vacation_bonus,
        taxable_gross: employee.taxable_gross,
        legal_discounts: employee.legal_discounts,
        net_payable_estimate: employee.net_payable_estimate,
        package_ids: employee.package_ids,
        warnings: employee.warnings,
        components: employee.components.map((component) => ({
          id: component.id,
          type: component.type,
          label: component.label,
          amount: component.amount,
          taxable: component.taxable,
          editable: component.editable,
          source: component.source,
        })),
      })),
    };
  }

  private async recalculatePayrollEmployeeResult(
    tx: Prisma.TransactionClient,
    employeeResultId: number,
  ): Promise<void> {
    const employee = await this.repo.findPayrollEmployeeResultWithComponents(
      employeeResultId,
      tx,
    );
    if (!employee) {
      throw new NotFoundException(
        `Resultado de colaborador #${employeeResultId} no encontrado`,
      );
    }

    const amountByType = new Map(
      employee.components.map((component) => [
        component.type,
        component.amount,
      ]),
    );
    const baseSalary = amountByType.get('BASE_SALARY') ?? 0;
    const fixedGratification = amountByType.get('FIXED_GRATIFICATION') ?? 0;
    const pointBonus = amountByType.get('POINT_BONUS') ?? 0;
    const salesCommission = amountByType.get('SALES_COMMISSION') ?? 0;
    const weeklyRest = amountByType.get('WEEKLY_REST') ?? 0;
    const qualityBonus = amountByType.get('QUALITY_BONUS') ?? 0;
    const vacationBonus = amountByType.get('VACATION_BONUS') ?? 0;
    const legalDiscounts = amountByType.get('LEGAL_DISCOUNT') ?? 0;
    const taxableGross =
      baseSalary +
      fixedGratification +
      pointBonus +
      salesCommission +
      weeklyRest +
      qualityBonus +
      vacationBonus;

    await this.repo.updatePayrollEmployeeResult(
      employeeResultId,
      {
        base_salary: baseSalary,
        fixed_gratification: fixedGratification,
        point_bonus: pointBonus,
        sales_commission: salesCommission,
        weekly_rest: weeklyRest,
        quality_bonus: qualityBonus,
        vacation_bonus: vacationBonus,
        taxable_gross: taxableGross,
        legal_discounts: legalDiscounts,
        net_payable_estimate: taxableGross - legalDiscounts,
      },
      tx,
    );
  }

  private async recalculatePayrollRun(
    tx: Prisma.TransactionClient,
    payrollRunId: number,
  ): Promise<PayrollRunSummary> {
    const employees = await this.repo.findPayrollEmployeeResultsByRun(
      payrollRunId,
      tx,
    );

    const run = await this.repo.updatePayrollRunTotals(
      payrollRunId,
      {
        employee_count: employees.length,
        base_salary_total: this.sumPayrollRows(employees, 'base_salary'),
        fixed_gratification_total: this.sumPayrollRows(
          employees,
          'fixed_gratification',
        ),
        point_bonus_total: this.sumPayrollRows(employees, 'point_bonus'),
        sales_commission_total: this.sumPayrollRows(
          employees,
          'sales_commission',
        ),
        weekly_rest_total: this.sumPayrollRows(employees, 'weekly_rest'),
        quality_bonus_total: this.sumPayrollRows(employees, 'quality_bonus'),
        vacation_bonus_total: this.sumPayrollRows(employees, 'vacation_bonus'),
        taxable_gross_total: this.sumPayrollRows(employees, 'taxable_gross'),
        legal_discounts_total: this.sumPayrollRows(
          employees,
          'legal_discounts',
        ),
        net_payable_total: this.sumPayrollRows(
          employees,
          'net_payable_estimate',
        ),
      },
      tx,
    );
    return this.mapPayrollRun(run);
  }

  private sumPayrollRows<
    T extends {
      [K in keyof T]: T[K];
    },
    K extends keyof T,
  >(rows: T[], key: K): number {
    return rows.reduce((acc, row) => {
      const value = row[key];
      return typeof value === 'number' ? acc + value : acc;
    }, 0);
  }

  private parseHolidaysCsv(
    csv: string,
    year: number,
    fallbackSourceLabel?: string,
  ): Prisma.holiday_calendarCreateManyInput[] {
    const normalized = csv.replace(/^\uFEFF/, '').trim();
    if (!normalized) {
      throw new BadRequestException('El CSV de feriados está vacío');
    }

    const lines = normalized.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2) {
      throw new BadRequestException(
        'El CSV debe incluir encabezado y al menos un feriado',
      );
    }

    const delimiter = this.detectCsvDelimiter(lines[0]);
    const headers = this.splitCsvLine(lines[0], delimiter).map((header) =>
      this.normalizeHeader(header),
    );
    const expected = ['fecha', 'nombre', 'tipo', 'pagado', 'activo', 'fuente'];
    if (headers.join('|') !== expected.join('|')) {
      throw new BadRequestException(
        `Encabezado CSV inválido. Usa: ${expected.join(',')}`,
      );
    }

    const seenDates = new Set<string>();
    return lines.slice(1).map((line, index) => {
      const columns = this.splitCsvLine(line, delimiter);
      if (columns.length !== expected.length) {
        throw new BadRequestException(
          `Fila ${index + 2}: se esperaban ${expected.length} columnas`,
        );
      }

      const [dateRaw, nameRaw, typeRaw, paidRaw, activeRaw, sourceRaw] =
        columns.map((column) => column.trim());
      const date = this.parseDateOnly(dateRaw, year, index + 2);
      if (seenDates.has(dateRaw)) {
        throw new BadRequestException(`Fila ${index + 2}: fecha duplicada`);
      }
      seenDates.add(dateRaw);

      const name = nameRaw.trim();
      if (!name) {
        throw new BadRequestException(`Fila ${index + 2}: nombre obligatorio`);
      }

      return {
        date,
        year,
        name,
        type: this.parseHolidayType(typeRaw, index + 2),
        paid: this.parseCsvBoolean(paidRaw, index + 2, 'pagado'),
        active: this.parseCsvBoolean(activeRaw, index + 2, 'activo'),
        source_label:
          this.normalizeText(sourceRaw) ??
          this.normalizeText(fallbackSourceLabel) ??
          null,
      };
    });
  }

  private detectCsvDelimiter(headerLine: string): ',' | ';' {
    return headerLine.includes(';') && !headerLine.includes(',') ? ';' : ',';
  }

  private splitCsvLine(line: string, delimiter: ',' | ';'): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      const nextChar = line[index + 1];
      if (char === '"' && nextChar === '"') {
        current += '"';
        index += 1;
        continue;
      }
      if (char === '"') {
        inQuotes = !inQuotes;
        continue;
      }
      if (char === delimiter && !inQuotes) {
        result.push(current);
        current = '';
        continue;
      }
      current += char;
    }

    result.push(current);
    return result;
  }

  private normalizeHeader(value: string): string {
    return value.trim().toLowerCase();
  }

  private parseDateOnly(value: string, year: number, row: number): Date {
    let date: Date;
    try {
      date = parseDateOnlyToUtcDate(value);
    } catch {
      throw new BadRequestException(
        `Fila ${row}: fecha debe usar formato YYYY-MM-DD`,
      );
    }

    if (date.getUTCFullYear() !== year) {
      throw new BadRequestException(
        `Fila ${row}: fecha no pertenece al año ${year}`,
      );
    }

    return date;
  }

  private parseDateOnlyAnyYear(value: string, field: string): Date {
    try {
      return parseDateOnlyToUtcDate(value);
    } catch {
      throw new BadRequestException(
        `La fecha ${field} debe usar formato YYYY-MM-DD`,
      );
    }
  }

  private parseHolidayType(value: string, row: number): holiday_type {
    const normalized = value.trim().toUpperCase();
    const allowed: holiday_type[] = ['PUBLIC', 'RELIGIOUS', 'COMPANY', 'OTHER'];
    if (!allowed.includes(normalized as holiday_type)) {
      throw new BadRequestException(
        `Fila ${row}: tipo debe ser ${allowed.join(', ')}`,
      );
    }
    return normalized as holiday_type;
  }

  private parseCsvBoolean(value: string, row: number, column: string): boolean {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'si', 'sí', 'yes'].includes(normalized)) return true;
    if (['false', '0', 'no'].includes(normalized)) return false;
    throw new BadRequestException(
      `Fila ${row}: ${column} debe ser true/false o si/no`,
    );
  }

  private formatDateOnly(date: Date): string {
    return formatDateOnlyUtc(date);
  }

  private calculatePaymentPeriod(
    year: number,
    month: number,
  ): { year: number; month: number } {
    // +1 mes: el paquete de origen P pertenece a la liquidación P+1, que se paga en P+2.
    const zeroBasedMonth = month - 1 + 1;
    return {
      year: year + Math.floor(zeroBasedMonth / 12),
      month: (zeroBasedMonth % 12) + 1,
    };
  }

  private buildCommissionPackageSnapshot(
    result: CommercialPeriodResult,
  ): Prisma.InputJsonValue {
    return {
      generated_at: new Date().toISOString(),
      rules: {
        delay_months: 1,
        minimum_points: MINIMUM_COMMISSION_POINTS,
        maximum_commissionable_points: MAXIMUM_COMMISSIONABLE_POINTS,
        sales_commission_source: 'sales_record.offers_price',
        quality_bonus_options: [...QUALITY_BONUS_OPTIONS],
        weekly_rest_base: 'point_bonus + sales_commission + quality_bonus',
      },
      preview: this.mapCommercialPeriodPreview(result),
    };
  }

  private async findCommissionPackageOrThrow(
    id: number,
  ): Promise<commission_package> {
    const commissionPackage = await this.repo.findCommissionPackageById(id);
    if (!commissionPackage) {
      throw new NotFoundException(`Paquete comisionable #${id} no encontrado`);
    }
    return commissionPackage;
  }

  private groupSalesByUser(
    sales: SaleContribution[],
  ): Map<number, SaleContribution[]> {
    const grouped = new Map<number, SaleContribution[]>();
    for (const sale of sales) {
      if (sale.seller_user_id === null) continue;
      const current = grouped.get(sale.seller_user_id) ?? [];
      current.push(sale);
      grouped.set(sale.seller_user_id, current);
    }
    return grouped;
  }

  private buildCommercialEmployeePreview(
    profile: EmployeeProfile,
    sales: SaleContribution[],
    tiers: CommissionPointTier[],
  ): CommercialEmployeePreview {
    const totalPoints = sales.reduce(
      (acc, sale) => acc + Number(sale.points),
      0,
    );
    const commissionablePoints = Math.min(
      totalPoints,
      MAXIMUM_COMMISSIONABLE_POINTS,
    );
    const qualifies = totalPoints >= MINIMUM_COMMISSION_POINTS;
    const tier = qualifies
      ? this.findTierForPoints(commissionablePoints, tiers)
      : null;
    const grossSalesCommission = sales.reduce(
      (acc, sale) => acc + sale.offers_price,
      0,
    );
    const salesCommission = qualifies ? grossSalesCommission : 0;
    const pointBonus = qualifies && tier ? tier.bonus_amount : 0;
    const qualityBonus = 0;
    const warnings = this.buildCommercialWarnings({
      qualifies,
      tier,
      totalPoints,
      commissionablePoints,
    });

    return {
      user_id: profile.user_id,
      employee_profile_id: profile.id,
      username: profile.user.username,
      full_name: this.displayUser(profile.user),
      run: profile.user.run,
      role_type: profile.role_type,
      supervisor_user_id: profile.supervisor_user_id,
      supervisor_name: profile.supervisor
        ? this.displayUser(profile.supervisor)
        : null,
      total_points: Number(totalPoints.toFixed(2)),
      commissionable_points: Number(commissionablePoints.toFixed(2)),
      sales_count: sales.length,
      gross_sales_commission: grossSalesCommission,
      sales_commission: salesCommission,
      point_bonus: pointBonus,
      quality_bonus: qualityBonus,
      commercial_variable: pointBonus + salesCommission + qualityBonus,
      tier: tier
        ? {
            id: tier.id,
            label: tier.label,
            min_points: tier.min_points,
            max_points: tier.max_points,
          }
        : null,
      qualifies,
      warnings,
    };
  }

  private findTierForPoints(
    points: number,
    tiers: CommissionPointTier[],
  ): CommissionPointTier | null {
    return (
      tiers.find((tier) => {
        if (points < tier.min_points) return false;
        return tier.max_points === null ? true : points <= tier.max_points;
      }) ?? null
    );
  }

  private buildCommercialWarnings(input: {
    qualifies: boolean;
    tier: CommissionPointTier | null;
    totalPoints: number;
    commissionablePoints: number;
  }): string[] {
    const warnings: string[] = [];
    if (!input.qualifies) {
      warnings.push('No alcanza el mínimo de 20 puntos para comisionar.');
    }
    if (input.qualifies && !input.tier) {
      warnings.push('No existe tramo activo para los puntos comisionables.');
    }
    if (input.totalPoints > input.commissionablePoints) {
      warnings.push('Los puntos exceden el máximo comisionable de 100.');
    }
    return warnings;
  }

  private displayUser(user: {
    username: string;
    nombre: string | null;
    apellido: string | null;
  }): string {
    const fullName = [user.nombre, user.apellido].filter(Boolean).join(' ');
    return fullName || user.username;
  }

  private sum<K extends keyof CommercialEmployeePreview>(
    employees: CommercialEmployeePreview[],
    key: K,
  ): number {
    return employees.reduce((acc, employee) => {
      const value = employee[key];
      return typeof value === 'number' ? acc + value : acc;
    }, 0);
  }

  private assertPeriod(year: number, month: number): void {
    this.assertYear(year);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new BadRequestException('El mes del periodo no es válido');
    }
  }

  private assertYear(year: number): void {
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      throw new BadRequestException('El año del periodo no es válido');
    }
  }

  private assertPointTierShape(
    minPoints: number,
    maxPoints: number | null | undefined,
  ): void {
    if (!Number.isFinite(minPoints)) {
      throw new BadRequestException('Los puntos del tramo deben ser numéricos');
    }
    if (!this.isQuarterStep(minPoints)) {
      throw new BadRequestException(
        'El mínimo de puntos debe usar incrementos de 0.25',
      );
    }
    if (maxPoints !== null && maxPoints !== undefined) {
      if (!Number.isFinite(maxPoints)) {
        throw new BadRequestException(
          'Los puntos del tramo deben ser numéricos',
        );
      }
      if (maxPoints <= minPoints) {
        throw new BadRequestException(
          'El máximo del tramo debe ser mayor que el mínimo. Para un tramo sin límite superior, deja el máximo vacío.',
        );
      }
      if (!this.isQuarterStep(maxPoints)) {
        throw new BadRequestException(
          'El máximo de puntos debe usar incrementos de 0.25',
        );
      }
    }
  }

  private isQuarterStep(value: number): boolean {
    return Math.abs(value * 4 - Math.round(value * 4)) < Number.EPSILON;
  }

  private assertLabel(label: string): void {
    if (!label.trim()) {
      throw new BadRequestException('El nombre del tramo es obligatorio');
    }
  }

  private async assertNoPointTierOverlap(
    minPoints: number,
    maxPoints: number | null | undefined,
    excludeId?: number,
  ): Promise<void> {
    let overlapping: { id: number; label: string } | null = null;

    // Load all active tiers (excluding the one being updated) and check overlap in memory
    const existingTiers =
      await this.repo.findPointTierOverlapCandidates(excludeId);

    const effectiveMax =
      maxPoints === null || maxPoints === undefined ? Infinity : maxPoints;

    overlapping =
      existingTiers.find((c) => {
        const cMin = Number(c.min_points);
        const cMax = c.max_points !== null ? Number(c.max_points) : Infinity;
        return cMin < effectiveMax && cMax > minPoints;
      }) ?? null;

    if (overlapping) {
      throw new ConflictException(
        `El tramo se solapa con "${overlapping.label}" (#${overlapping.id})`,
      );
    }
  }

  private async assertUserExists(userId: number): Promise<void> {
    const user = await this.repo.findActiveUserById(userId);

    if (!user) {
      throw new NotFoundException(`Usuario #${userId} no encontrado`);
    }
  }

  private async assertSupervisorIsValid(
    userId: number,
    supervisorUserId: number | null | undefined,
  ): Promise<void> {
    if (supervisorUserId === undefined || supervisorUserId === null) return;
    if (supervisorUserId === userId) {
      throw new BadRequestException(
        'El colaborador no puede supervisarse a sí mismo',
      );
    }

    const supervisor = await this.repo.findActiveUserById(supervisorUserId);

    if (!supervisor) {
      throw new NotFoundException(
        `Supervisor #${supervisorUserId} no encontrado`,
      );
    }
  }
}
