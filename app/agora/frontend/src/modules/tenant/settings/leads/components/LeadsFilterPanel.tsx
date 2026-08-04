import { ChevronDown, ChevronUp, Filter } from "lucide-react";
import type { LeadsFilter } from "@/services/leads.service";
import { FLOW_OPTIONS, inputCls, selectCls } from "../constants";

interface Props {
  filtersOpen: boolean;
  onToggleOpen: () => void;
  draftFilters: LeadsFilter;
  onDraftChange: (patch: Partial<LeadsFilter>) => void;
  onApply: () => void;
  onReset: () => void;
}

export function LeadsFilterPanel({
  filtersOpen, onToggleOpen, draftFilters, onDraftChange, onApply, onReset,
}: Props) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={onToggleOpen}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground transition"
      >
        <span className="flex items-center gap-2">
          <Filter size={14} />
          Filtros
        </span>
        {filtersOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {filtersOpen && (
        <div className="border-t border-border px-4 pb-4 pt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-1">Desde</label>
            <input id="leads-1"
              type="date"
              value={draftFilters.dateFrom ?? ""}
              onChange={(e) => onDraftChange({ dateFrom: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-2">Hasta</label>
            <input id="leads-2"
              type="date"
              value={draftFilters.dateTo ?? ""}
              onChange={(e) => onDraftChange({ dateTo: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-3">Estado hilo</label>
            <select id="leads-3"
              value={draftFilters.status ?? ""}
              onChange={(e) => onDraftChange({ status: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="OPEN">OPEN</option>
              <option value="ARCHIVED">ARCHIVED</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-4">Modo</label>
            <select id="leads-4"
              value={draftFilters.mode ?? ""}
              onChange={(e) => onDraftChange({ mode: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="HUMAN">HUMAN</option>
              <option value="SYSTEM">SYSTEM</option>
              <option value="SIMPLIFICA">SIMPLIFICA</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-5">Resultado lead</label>
            <select id="leads-5"
              value={draftFilters.leadResult ?? ""}
              onChange={(e) => onDraftChange({ leadResult: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="EN_PROCESO">En proceso</option>
              <option value="GANADO">Ganado</option>
              <option value="PERDIDO">Perdido</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-canal">Canal</label>
            <select id="leads-canal"
              value={draftFilters.canal ?? ""}
              onChange={(e) => onDraftChange({ canal: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="MARKETPLACE">Marketplace</option>
              <option value="FANPAGE">Fanpage</option>
              <option value="INSTAGRAM">Instagram</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-anuncio">Anuncio</label>
            <select id="leads-anuncio"
              value={draftFilters.anuncio ?? ""}
              onChange={(e) => onDraftChange({ anuncio: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="con">Con anuncio</option>
              <option value="sin">Orgánico</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-6">Flujo</label>
            <select id="leads-6"
              value={draftFilters.flow ?? ""}
              onChange={(e) => onDraftChange({ flow: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              {FLOW_OPTIONS.map((flow) => (
                <option key={flow.key} value={flow.key}>{flow.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-7">Rango edad</label>
            <select id="leads-7"
              value={draftFilters.ageRange ?? ""}
              onChange={(e) => onDraftChange({ ageRange: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="NO_DEFINIDO">No definido</option>
              <option value="18_25">18-25</option>
              <option value="26_35">26-35</option>
              <option value="36_45">36-45</option>
              <option value="46_55">46-55</option>
              <option value="56_65">56-65</option>
              <option value="65_MAS">65+</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-8">Sexo</label>
            <select id="leads-8"
              value={draftFilters.sex ?? ""}
              onChange={(e) => onDraftChange({ sex: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="NO_IDENTIFICADO">No identificado</option>
              <option value="MASCULINO">Masculino</option>
              <option value="FEMENINO">Femenino</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-9">Stage actual</label>
            <input id="leads-9"
              type="text"
              value={draftFilters.stage ?? ""}
              onChange={(e) => onDraftChange({ stage: e.target.value || undefined })}
              placeholder="Ej: intencion_ofertas"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="leads-10">Lifecycle</label>
            <select id="leads-10"
              value={draftFilters.lifecycle ?? ""}
              onChange={(e) => onDraftChange({ lifecycle: e.target.value || undefined })}
              className={selectCls}
            >
              <option value="">Todos</option>
              <option value="NEW">NEW</option>
              <option value="QUALIFIED">QUALIFIED</option>
              <option value="CHURNED">CHURNED</option>
              <option value="BLOCKED">BLOCKED</option>
            </select>
          </div>

          <div className="col-span-full flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onReset}
              className="h-9 rounded-md border border-border px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              Restablecer
            </button>
            <button
              type="button"
              onClick={onApply}
              className="h-9 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:opacity-90"
            >
              Aplicar filtros
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
