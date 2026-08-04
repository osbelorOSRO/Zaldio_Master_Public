import type { CommissionPackage, WeeklyRestPreview } from "../types/commissionPackage";
import { formatPeriod, money, QUALITY_BONUS_OPTIONS, SELECT_CLS } from "./shared";

type WeeklyRestPreviewCardProps = {
  weeklyRestPreview: WeeklyRestPreview;
  commissionPackages: CommissionPackage[];
  qualityBonusSavingKey: string | null;
  qualityBonusDrafts: Record<string, number>;
  onQualityBonusDraftChange: (savingKey: string, amount: number) => void;
  onApplyQualityBonus: (packageId: number, employeeProfileId: number, amount: number) => void;
};

export function WeeklyRestPreviewCard({
  weeklyRestPreview,
  commissionPackages,
  qualityBonusSavingKey,
  qualityBonusDrafts,
  onQualityBonusDraftChange,
  onApplyQualityBonus,
}: WeeklyRestPreviewCardProps) {
  const previewPackage = commissionPackages.find((pkg) => pkg.id === weeklyRestPreview.package_id);
  const canEditQualityBonus = previewPackage?.status === "CALCULATED";

  return (
    <div className="mt-6 rounded-xl border border-border bg-background p-4">
      <div className="mb-3 flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="font-semibold">Semana corrida</h3>
          <p className="text-sm text-muted-foreground">
            Origen {formatPeriod(weeklyRestPreview.origin_year, weeklyRestPreview.origin_month)} · Liquidación {formatPeriod(weeklyRestPreview.payment_year, weeklyRestPreview.payment_month)}
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <span className="rounded-lg border border-border px-3 py-2"><span className="block text-xs text-muted-foreground">Días laborales</span><strong>{weeklyRestPreview.labor_days_count}</strong></span>
          <span className="rounded-lg border border-border px-3 py-2"><span className="block text-xs text-muted-foreground">Días pagables</span><strong>{weeklyRestPreview.payable_non_working_days_count}</strong></span>
          <span className="rounded-lg border border-border px-3 py-2"><span className="block text-xs text-muted-foreground">Base variable</span><strong>{money(weeklyRestPreview.totals.commercial_variable)}</strong></span>
          <span className="rounded-lg border border-border px-3 py-2"><span className="block text-xs text-muted-foreground">Total semana corrida</span><strong>{money(weeklyRestPreview.totals.weekly_rest)}</strong></span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-[850px] w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-3 pr-4">Colaborador</th>
              <th className="py-3 pr-4">Bono móvil</th>
              <th className="py-3 pr-4">Comisión ventas</th>
              <th className="py-3 pr-4">Bono calidad</th>
              <th className="py-3 pr-4">Variable comercial</th>
              <th className="py-3 pr-4">Semana corrida</th>
            </tr>
          </thead>
          <tbody>
            {weeklyRestPreview.employees.map((e) => {
              const savingKey = `${weeklyRestPreview.package_id}-${e.employee_profile_id}`;
              const saving = qualityBonusSavingKey === savingKey;
              const selectedQualityBonus = qualityBonusDrafts[savingKey] ?? e.quality_bonus;

              return (
                <tr key={e.user_id} className="border-b border-border/70">
                  <td className="py-3 pr-4"><span className="block font-semibold">{e.full_name}</span><span className="text-xs text-muted-foreground">{e.run ?? e.username}</span></td>
                  <td className="py-3 pr-4">{money(e.point_bonus)}</td>
                  <td className="py-3 pr-4">{money(e.sales_commission)}</td>
                  <td className="py-3 pr-4">
                    <div className="flex min-w-[220px] gap-2">
                      <select aria-label="Seleccionar bono de calidad"
                        className={`${SELECT_CLS} min-w-[120px]`}
                        value={selectedQualityBonus}
                        disabled={!canEditQualityBonus || saving}
                        onChange={(event) => onQualityBonusDraftChange(savingKey, Number(event.target.value))}
                      >
                        {QUALITY_BONUS_OPTIONS.map((amount) => (
                          <option key={amount} value={amount}>{money(amount)}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!canEditQualityBonus || saving || selectedQualityBonus === e.quality_bonus}
                        onClick={() => onApplyQualityBonus(weeklyRestPreview.package_id, e.employee_profile_id, selectedQualityBonus)}
                        className="rounded-lg border border-primary/40 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-40"
                      >
                        {saving ? "Aplicando" : "Aplicar"}
                      </button>
                    </div>
                  </td>
                  <td className="py-3 pr-4">{money(e.commercial_variable)}</td>
                  <td className="py-3 pr-4 font-semibold">{money(e.weekly_rest)}</td>
                </tr>
              );
            })}
            {weeklyRestPreview.employees.length === 0 && (
              <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Sin colaboradores en el snapshot.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
