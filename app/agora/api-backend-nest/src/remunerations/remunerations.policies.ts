import { commission_package_status, payroll_run_status } from '@prisma/client';

export type PayrollPeriod = {
  year: number;
  month: number;
};

export type CommercialPeriod = {
  year: number;
  month: number;
};

export type PaymentPeriod = {
  year: number;
  month: number;
};

export type CommissionPackageLifecycle = {
  status: commission_package_status;
};

export type PayrollRunLifecycle = {
  status: payroll_run_status;
};

type PayrollDraftGenerationContext = {
  existingStatus: payroll_run_status | null;
  hasAnyRun: boolean;
  previousRunStatus: payroll_run_status | null;
  hasCommissionPackage: boolean;
};

type PayrollDraftBlockReason =
  | 'PREVIOUS_PERIOD_MISSING'
  | 'EXISTING_RUN_LOCKED'
  | 'COMMISSION_PACKAGE_MISSING';

type PayrollApprovalPackageDependencies = {
  pendingCommissionPackageCount: number;
};

type PayrollSequenceContext = {
  hasAnyRun: boolean;
  previousRunStatus: payroll_run_status | null;
};

const CLOSED_COMMISSION_PACKAGE_STATUSES: commission_package_status[] = [
  'APPROVED',
  'PACKAGED',
  'LIQUIDATED',
];

export const APPROVED_FOR_PAYROLL_COMMISSION_PACKAGE_STATUSES: commission_package_status[] =
  ['APPROVED', 'PACKAGED', 'LIQUIDATED', 'ANNULLED'];

const LOCKED_PAYROLL_RUN_STATUSES: payroll_run_status[] = ['APPROVED', 'PAID'];

const APPROVABLE_PAYROLL_RUN_STATUSES: payroll_run_status[] = [
  'DRAFT',
  'CALCULATED',
];

export const CommissionPackageLifecycle = {
  canRegenerate(status: commission_package_status): boolean {
    return !CLOSED_COMMISSION_PACKAGE_STATUSES.includes(status);
  },

  approvalStartDate(period: CommercialPeriod): Date {
    return new Date(Date.UTC(period.year, period.month, 1));
  },

  approvalStartLabel(period: CommercialPeriod): string {
    const nextMonth = period.month + 1 > 12 ? 1 : period.month + 1;
    const nextYear = period.month + 1 > 12 ? period.year + 1 : period.year;
    return `${String(nextMonth).padStart(2, '0')}/${nextYear}`;
  },

  canApproveStatus(status: commission_package_status): boolean {
    return status === 'CALCULATED';
  },

  canApprove(
    status: commission_package_status,
    now: Date,
    period: CommercialPeriod,
  ): boolean {
    return (
      this.canApproveStatus(status) && now >= this.approvalStartDate(period)
    );
  },

  isApprovedForPayroll(status: commission_package_status): boolean {
    return APPROVED_FOR_PAYROLL_COMMISSION_PACKAGE_STATUSES.includes(status);
  },

  canAnnul(status: commission_package_status): boolean {
    return status !== 'LIQUIDATED';
  },
};

export const PayrollRunLifecycle = {
  getGenerateDraftBlockReason(
    context: PayrollDraftGenerationContext,
  ): PayrollDraftBlockReason | null {
    if (
      context.hasAnyRun &&
      (!context.previousRunStatus || context.previousRunStatus === 'ANNULLED')
    ) {
      return 'PREVIOUS_PERIOD_MISSING';
    }
    if (context.existingStatus && !this.canRegenerate(context.existingStatus)) {
      return 'EXISTING_RUN_LOCKED';
    }
    if (!context.hasCommissionPackage) {
      return 'COMMISSION_PACKAGE_MISSING';
    }
    return null;
  },

  canGenerateDraft(context: PayrollDraftGenerationContext): boolean {
    return this.getGenerateDraftBlockReason(context) === null;
  },

  canRegenerate(status: payroll_run_status): boolean {
    return !LOCKED_PAYROLL_RUN_STATUSES.includes(status);
  },

  canApprove(
    status: payroll_run_status,
    packageDependencies: PayrollApprovalPackageDependencies = {
      pendingCommissionPackageCount: 0,
    },
  ): boolean {
    return (
      APPROVABLE_PAYROLL_RUN_STATUSES.includes(status) &&
      packageDependencies.pendingCommissionPackageCount === 0
    );
  },

  canAnnul(status: payroll_run_status): boolean {
    return status !== 'PAID';
  },
};

export function resolvePreviousPayrollPeriod(
  period: PayrollPeriod,
): PayrollPeriod {
  return {
    year: period.month === 1 ? period.year - 1 : period.year,
    month: period.month === 1 ? 12 : period.month - 1,
  };
}

export const PayrollSequencePolicy = {
  canGenerateAfterPreviousPeriod(context: PayrollSequenceContext): boolean {
    return (
      !context.hasAnyRun ||
      (context.previousRunStatus !== null &&
        context.previousRunStatus !== 'ANNULLED')
    );
  },
};

export const PayrollCommissionEligibility = {
  hasPayablePackage(
    commissionPackage: { id: number } | null | undefined,
  ): boolean {
    return Boolean(commissionPackage);
  },
};

export const VacationDomainBoundary = {
  legalRequestsCreateBonusPeriods: false,
  bonusPeriodsConsumeLegalEntitlement: false,
} as const;
