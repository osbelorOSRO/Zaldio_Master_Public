import type { LegalDeductionType } from "../types/commissionPackage";

export const INPUT_CLS = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
export const SELECT_CLS = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

export const deductionTypeLabels: Record<LegalDeductionType, string> = {
  AFP: "AFP",
  HEALTH: "Salud",
  UNEMPLOYMENT: "Cesantía",
  OTHER: "Otro",
};

export const money = (v: number) => `$${v.toLocaleString("es-CL")}`;
