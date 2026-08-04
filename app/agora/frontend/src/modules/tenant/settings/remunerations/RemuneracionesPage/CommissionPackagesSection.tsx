import { PackagePlus } from "lucide-react";
import type { CommissionPackage, WeeklyRestPreview } from "../types/commissionPackage";
import { PackageTable } from "./PackageTable";
import { SectionCard } from "./SectionCard";
import { formatPeriod, prevPeriod } from "./shared";
import { WeeklyRestPreviewCard } from "./WeeklyRestPreviewCard";

type CommissionPackagesSectionProps = {
  year: number;
  month: number;
  commissionPackages: CommissionPackage[];
  packageLoading: "prev" | "curr" | null;
  weeklyRestLoadingId: number | null;
  weeklyRestPreview: WeeklyRestPreview | null;
  qualityBonusSavingKey: string | null;
  qualityBonusDrafts: Record<string, number>;
  onQualityBonusDraftChange: (savingKey: string, amount: number) => void;
  onGeneratePackage: (originYear: number, originMonth: number, slot: "prev" | "curr") => void;
  onApprovePackage: (pkg: CommissionPackage) => void;
  onAnnulPackage: (pkg: CommissionPackage) => void;
  onLoadWeeklyRest: (pkg: CommissionPackage) => void;
  onApplyQualityBonus: (packageId: number, employeeProfileId: number, amount: number) => void;
};

export function CommissionPackagesSection({
  year,
  month,
  commissionPackages,
  packageLoading,
  weeklyRestLoadingId,
  weeklyRestPreview,
  qualityBonusSavingKey,
  qualityBonusDrafts,
  onQualityBonusDraftChange,
  onGeneratePackage,
  onApprovePackage,
  onAnnulPackage,
  onLoadWeeklyRest,
  onApplyQualityBonus,
}: CommissionPackagesSectionProps) {
  const prev = prevPeriod(year, month);
  const pkgsNMinus1 = commissionPackages.filter(
    (p) => p.payment_year === year && p.payment_month === month
  );
  const nextM = month === 12 ? 1 : month + 1;
  const nextY = month === 12 ? year + 1 : year;
  const pkgsN = commissionPackages.filter(
    (p) => p.payment_year === nextY && p.payment_month === nextM
  );

  return (
    <SectionCard
      title="Comisiones y paquetización"
      description={`Dos paquetes relevantes para la liquidación de ${formatPeriod(year, month)}.`}
    >
      <div className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">
              Paquete N-1 — comisiones de <span className="text-primary">{formatPeriod(prev.year, prev.month)}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Va incluido en la liquidación de {formatPeriod(year, month)}. Debe estar <strong>aprobado</strong> para poder aprobar la liquidación.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGeneratePackage(prev.year, prev.month, "prev")}
            disabled={packageLoading !== null}
            className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input disabled:opacity-50"
          >
            <PackagePlus size={16} />
            {packageLoading === "prev" ? "Generando..." : `Generar/actualizar paquete ${formatPeriod(prev.year, prev.month)}`}
          </button>
        </div>
        <PackageTable
          pkgs={pkgsNMinus1}
          packageLoading={packageLoading}
          weeklyRestLoadingId={weeklyRestLoadingId}
          approvePackage={onApprovePackage}
          annulPackage={onAnnulPackage}
          loadWeeklyRest={onLoadWeeklyRest}
        />
      </div>

      <div className="border-t border-border/60 pt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">
              Paquete N — comisiones de <span className="text-primary">{formatPeriod(year, month)}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Se liquidará en {formatPeriod(nextY, nextM)}. Puedes generar el cálculo ahora; solo se podrá aprobar a partir del 1 de {formatPeriod(nextY, nextM)}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGeneratePackage(year, month, "curr")}
            disabled={packageLoading !== null}
            className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input disabled:opacity-50"
          >
            <PackagePlus size={16} />
            {packageLoading === "curr" ? "Generando..." : `Generar/actualizar paquete ${formatPeriod(year, month)}`}
          </button>
        </div>
        <PackageTable
          pkgs={pkgsN}
          packageLoading={packageLoading}
          weeklyRestLoadingId={weeklyRestLoadingId}
          approvePackage={onApprovePackage}
          annulPackage={onAnnulPackage}
          loadWeeklyRest={onLoadWeeklyRest}
        />
      </div>

      {weeklyRestPreview && (
        <WeeklyRestPreviewCard
          weeklyRestPreview={weeklyRestPreview}
          commissionPackages={commissionPackages}
          qualityBonusSavingKey={qualityBonusSavingKey}
          qualityBonusDrafts={qualityBonusDrafts}
          onQualityBonusDraftChange={onQualityBonusDraftChange}
          onApplyQualityBonus={onApplyQualityBonus}
        />
      )}
    </SectionCard>
  );
}
