import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { SaleMonthlyPoints } from "@/modules/tenant/settings/ventas/types/salesRecord";
import { RANGO_LABELS } from "@/modules/tenant/settings/ventas/types/salesRecord";
import { progressInfo } from "../utils";

interface Props {
  mesNombre: string;
  puntos: SaleMonthlyPoints | null;
  onPrev: () => void;
  onNext: () => void;
}

export const PuntosCard: React.FC<Props> = ({ mesNombre, puntos, onPrev, onNext }) => {
  const { percent, label } = progressInfo(puntos?.total_points ?? 0, puntos?.active_range ?? 1);

  return (
    <div className="space-y-4 border-b border-border pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onPrev}
          className="text-muted-foreground hover:text-foreground transition"
          aria-label="Mes anterior"
        >
          <ChevronLeft size={18} />
        </button>
        <h2 className="text-base font-semibold text-foreground tracking-tight">{mesNombre}</h2>
        <button
          type="button"
          onClick={onNext}
          className="text-muted-foreground hover:text-foreground transition"
          aria-label="Mes siguiente"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="flex items-end gap-3">
        <span className="text-4xl font-bold text-foreground tabular-nums">
          {puntos?.total_points ?? 0}
        </span>
        <span className="text-sm text-muted-foreground mb-1">puntos acumulados</span>
        <span className="ml-auto text-xs font-semibold px-2.5 py-1 rounded-full border border-border text-primary">
          {RANGO_LABELS[puntos?.active_range ?? 1]}
        </span>
      </div>

      <div>
        <div className="w-full bg-input rounded-full h-1.5">
          <div
            className="bg-primary h-1.5 rounded-full transition-all duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
};
