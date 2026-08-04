export type TenantsTotals = {
  total: number;
  active: number;
  suspended: number;
  archived: number;
};

export function TenantsStatsBar({ totals }: { totals: TenantsTotals }) {
  const items = [
    { label: "Total", value: totals.total },
    { label: "Activos", value: totals.active },
    { label: "Suspendidos", value: totals.suspended },
    { label: "Archivados", value: totals.archived },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-xl border border-border bg-muted px-4 py-3">
          <div className="text-xs text-muted-foreground">{item.label}</div>
          <div className="mt-1 text-2xl font-bold">{item.value}</div>
        </div>
      ))}
    </div>
  );
}
