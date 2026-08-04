import type { CommissionPackageStatus, PayrollRunStatus } from "../types/commissionPackage";

export const INPUT_CLS = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
export const SELECT_CLS = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
export const QUALITY_BONUS_OPTIONS = [0, 50000, 80000, 100000] as const;

export const packageStatusLabels: Record<CommissionPackageStatus, string> = {
  CALCULATED: "Calculado",
  APPROVED: "Aprobado",
  PACKAGED: "Empaquetado",
  LIQUIDATED: "Liquidado",
  ANNULLED: "Anulado",
};

export const payrollStatusLabels: Record<PayrollRunStatus, string> = {
  DRAFT: "Borrador",
  CALCULATED: "Calculada",
  APPROVED: "Aprobada",
  PAID: "Pagada",
  ANNULLED: "Anulada",
};

export const money = (v: number) => `$${v.toLocaleString("es-CL")}`;
export const formatPeriod = (y: number, m: number) => `${String(m).padStart(2, "0")}/${y}`;
export const prevPeriod = (y: number, m: number) => (m === 1 ? { year: y - 1, month: 12 } : { year: y, month: m - 1 });

export const displayUser = (u: { username: string; nombre?: string | null; apellido?: string | null }) => {
  const name = [u.nombre, u.apellido].filter(Boolean).join(" ").trim();
  return name || u.username;
};
