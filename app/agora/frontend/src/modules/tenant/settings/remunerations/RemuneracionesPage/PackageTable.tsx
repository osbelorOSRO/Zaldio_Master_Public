import { Ban, Calculator, CheckCircle2 } from "lucide-react";
import type { CommissionPackage } from "../types/commissionPackage";
import { formatPeriod, money, packageStatusLabels } from "./shared";

type PackageTableProps = {
  pkgs: CommissionPackage[];
  packageLoading: "prev" | "curr" | null;
  weeklyRestLoadingId: number | null;
  approvePackage: (pkg: CommissionPackage) => void;
  annulPackage: (pkg: CommissionPackage) => void;
  loadWeeklyRest: (pkg: CommissionPackage) => void;
};

export function PackageTable({
  pkgs,
  packageLoading,
  weeklyRestLoadingId,
  approvePackage,
  annulPackage,
  loadWeeklyRest,
}: PackageTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[980px] w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
          <tr className="border-b border-border">
            <th className="py-3 pr-4">Período origen</th>
            <th className="py-3 pr-4">Estado</th>
            <th className="py-3 pr-4">Colaboradores</th>
            <th className="py-3 pr-4">Ventas</th>
            <th className="py-3 pr-4">Puntos</th>
            <th className="py-3 pr-4">Bono móvil</th>
            <th className="py-3 pr-4">Comisión ventas</th>
            <th className="py-3 pr-4">Bono calidad</th>
            <th className="py-3 pr-4">Total variable</th>
            <th className="py-3 pr-4 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {pkgs.map((pkg) => (
            <tr key={pkg.id} className="border-b border-border/70">
              <td className="py-3 pr-4 font-semibold">{formatPeriod(pkg.origin_year, pkg.origin_month)}</td>
              <td className="py-3 pr-4">{packageStatusLabels[pkg.status]}</td>
              <td className="py-3 pr-4">{pkg.employee_count}</td>
              <td className="py-3 pr-4">{pkg.sales_count}</td>
              <td className="py-3 pr-4">{pkg.total_points.toFixed(2)}</td>
              <td className="py-3 pr-4">{money(pkg.point_bonus_total)}</td>
              <td className="py-3 pr-4">{money(pkg.sales_commission_total)}</td>
              <td className="py-3 pr-4">{money(pkg.quality_bonus_total)}</td>
              <td className="py-3 pr-4 font-semibold">{money(pkg.commercial_variable_total)}</td>
              <td className="py-3 pr-4 text-right">
                <div className="inline-flex gap-2">
                  <button type="button" onClick={() => approvePackage(pkg)} disabled={packageLoading !== null || pkg.status !== "CALCULATED"} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-foreground disabled:opacity-40">
                    <CheckCircle2 size={14} /> Aprobar
                  </button>
                  <button type="button" onClick={() => annulPackage(pkg)} disabled={packageLoading !== null || pkg.status === "LIQUIDATED" || pkg.status === "ANNULLED"} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive disabled:opacity-40">
                    <Ban size={14} /> Anular
                  </button>
                  <button type="button" onClick={() => loadWeeklyRest(pkg)} disabled={pkg.status === "ANNULLED" || weeklyRestLoadingId === pkg.id} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40">
                    <Calculator size={14} /> {weeklyRestLoadingId === pkg.id ? "Calculando" : "Semana corrida"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {pkgs.length === 0 && (
            <tr><td colSpan={10} className="py-6 text-center text-muted-foreground text-sm italic">Sin paquete generado todavía.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
