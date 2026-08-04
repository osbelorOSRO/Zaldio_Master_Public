import React from "react";
import { SlidersHorizontal } from "lucide-react";
import type { DashFilters } from "@/services/estadisticas.service";

const CANAL_LABELS: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  MARKETPLACE: "Marketplace",
  FANPAGE: "Fanpage",
  INSTAGRAM: "Instagram",
};

const SEX_OPTIONS = [
  { value: "", label: "Todos los sexos" },
  { value: "MASCULINO", label: "Hombre" },
  { value: "FEMENINO", label: "Mujer" },
  { value: "NO_IDENTIFICADO", label: "No identificado" },
];

const AGE_OPTIONS = [
  { value: "", label: "Todos los rangos" },
  { value: "RANGO_18_24", label: "18-24" },
  { value: "RANGO_25_34", label: "25-34" },
  { value: "RANGO_35_44", label: "35-44" },
  { value: "RANGO_45_54", label: "45-54" },
  { value: "RANGO_55_64", label: "55-64" },
  { value: "RANGO_65_PLUS", label: "65+" },
];

interface Props {
  draft: DashFilters;
  canales: string[];
  onChange: (f: DashFilters) => void;
  onApply: () => void;
  loading: boolean;
}

export const DashFiltersBar: React.FC<Props> = ({ draft, canales, onChange, onApply, loading }) => {
  const set = (key: keyof DashFilters, value: string) =>
    onChange({ ...draft, [key]: value || undefined });

  const allCanales = ["", ...canales];

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <SlidersHorizontal className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />

      {/* Canal */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground" htmlFor="dash-filter-1">Canal</label>
        <select id="dash-filter-1"
          className="rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground"
          value={draft.canal ?? ""}
          onChange={(e) => set("canal", e.target.value)}
        >
          <option value="">Todos los canales</option>
          {allCanales.filter(Boolean).map((c) => (
            <option key={c} value={c}>{CANAL_LABELS[c] ?? c}</option>
          ))}
        </select>
      </div>

      {/* Sexo */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground" htmlFor="dash-filter-2">Sexo</label>
        <select id="dash-filter-2"
          className="rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground"
          value={draft.sex ?? ""}
          onChange={(e) => set("sex", e.target.value)}
        >
          {SEX_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {/* Rango etario */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground" htmlFor="dash-filter-3">Rango etario</label>
        <select id="dash-filter-3"
          className="rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground"
          value={draft.age_range ?? ""}
          onChange={(e) => set("age_range", e.target.value)}
        >
          {AGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {/* Desde */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground" htmlFor="dash-filter-4">Desde</label>
        <input id="dash-filter-4"
          type="date"
          className="rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground"
          value={draft.from.slice(0, 10)}
          onChange={(e) => set("from", e.target.value ? `${e.target.value}T00:00:00.000Z` : draft.from)}
        />
      </div>

      {/* Hasta */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground" htmlFor="dash-filter-5">Hasta</label>
        <input id="dash-filter-5"
          type="date"
          className="rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground"
          value={draft.to.slice(0, 10)}
          onChange={(e) => set("to", e.target.value ? `${e.target.value}T23:59:59.000Z` : draft.to)}
        />
      </div>

      <button
        type="button"
        onClick={onApply}
        disabled={loading}
        className="ml-auto rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        {loading ? "Cargando..." : "Aplicar"}
      </button>
    </div>
  );
};
