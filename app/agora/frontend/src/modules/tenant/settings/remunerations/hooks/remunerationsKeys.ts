/** Query keys de React Query del dominio Remuneraciones — fuente unica para no duplicar arreglos a mano. */
export const remunerationsKeys = {
  profiles: () => ["remunerations", "profiles"] as const,
  packages: () => ["remunerations", "packages"] as const,
  payrollRuns: () => ["remunerations", "payroll-runs"] as const,
  vacations: (year: number, month: number) => ["remunerations", "vacations", year, month] as const,
};
