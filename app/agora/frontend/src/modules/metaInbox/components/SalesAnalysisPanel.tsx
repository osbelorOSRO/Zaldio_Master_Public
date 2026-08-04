import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Save, CheckCircle, TrendingUp } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";
import { s } from "../styles";
import { AGE_RANGE_OPTIONS, LEAD_TYPE_OPTIONS, RESULT_OPTIONS, SEX_OPTIONS } from "../constants";
import type { SalesAnalysisUpdate } from "@/types/metaInbox";

type Plan = { codigo: string; nombre: string | null; precio_base: string | null; lineas: number | null };
type CatalogOption = { id: string; category: string; value: string; label: string; sortOrder: number; active: boolean };

function useCatalog(category: string, enabled: boolean) {
  return useQuery<CatalogOption[]>({
    queryKey: ["leadCatalog", category],
    queryFn: async () => {
      try {
        const response = await apiClient.get<CatalogOption[]>(`${env.apiUrl}/api/panel/threads/lead-catalog`);
        const all = Array.isArray(response.data) ? response.data : [];
        return all.filter((o) => o.category === category && o.active).sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60_000,
    enabled,
  });
}

interface Props {
  form: SalesAnalysisUpdate;
  saving: boolean;
  saved: boolean;
  onChange: (patch: Partial<SalesAnalysisUpdate>) => void;
  onToggleTag: (tag: string) => void;
  onSave: () => void;
}

export const SalesAnalysisPanel: React.FC<Props> = ({ form, saving, saved, onChange, onToggleTag, onSave }) => {
  const [open, setOpen] = useState(false);

  const { data: customerTypes = [] }  = useCatalog("customer_type",   open);
  const { data: purchaseIntents = [] } = useCatalog("purchase_intent", open);
  const { data: saleTypes = [] }      = useCatalog("sale_type",       open);
  const { data: lossReasons = [] }    = useCatalog("loss_reason",     open);
  const { data: verbTags = [] }       = useCatalog("verbalization_tag", open);

  const { data: planes = [] } = useQuery<Plan[]>({
    queryKey: ["offers", "list"],
    queryFn: async () => {
      try {
        const response = await apiClient.get<Plan[]>(`${env.apiUrl}/api/panel/offers`);
        return Array.isArray(response.data) ? response.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60_000,
    enabled: open,
  });

  const isGanado  = form.result === "GANADO";
  const isPerdido = form.result === "PERDIDO";
  const activeTags = useMemo(
    () => new Set(form.verbalizationTags ?? []),
    [form.verbalizationTags],
  );

  return (
    <div className="border-t border-border pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <TrendingUp size={13} />
          Análisis de venta
        </span>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>

      {open && (
        <div className="mt-2 flex flex-col gap-2">

          <Field label="Tipo de lead">
            <select className={s.contactInput} value={form.leadType ?? "DESCONOCIDO"} onChange={(e) => onChange({ leadType: e.target.value })}>
              {LEAD_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>

          <Field label="Rango de edad">
            <select className={s.contactInput} value={form.ageRange ?? "NO_DEFINIDO"} onChange={(e) => onChange({ ageRange: e.target.value })}>
              {AGE_RANGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>

          <Field label="Sexo">
            <select className={s.contactInput} value={form.sex ?? "NO_IDENTIFICADO"} onChange={(e) => onChange({ sex: e.target.value })}>
              {SEX_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>

          <Field label="Tipo de cliente">
            <select className={s.contactInput} value={form.customerType ?? "NO_DEFINIDO"} onChange={(e) => onChange({ customerType: e.target.value })}>
              {customerTypes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>

          <Field label="Intención de contratación">
            <select className={s.contactInput} value={form.purchaseIntent ?? "NO_DEFINIDO"} onChange={(e) => onChange({ purchaseIntent: e.target.value })}>
              {purchaseIntents.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>

          <Field label="Resultado del lead">
            <select className={s.contactInput} value={form.result ?? "EN_PROCESO"} onChange={(e) => onChange({ result: e.target.value })}>
              {RESULT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>

          {isGanado && (
            <>
              <Field label="Plan contratado">
                <select className={s.contactInput} value={form.planContracted ?? ""} onChange={(e) => onChange({ planContracted: e.target.value || null })}>
                  <option value="">Sin seleccionar</option>
                  {planes.map((p) => {
                    const parts = [p.codigo, p.nombre, p.precio_base, p.lineas != null ? String(p.lineas) : null].filter(Boolean);
                    return (
                      <option key={p.codigo} value={p.codigo}>
                        {parts.join("-")}
                      </option>
                    );
                  })}
                </select>
              </Field>

              <Field label="Modalidad">
                <select className={s.contactInput} value={form.saleType ?? "NO_DEFINIDO"} onChange={(e) => onChange({ saleType: e.target.value === "NO_DEFINIDO" ? null : e.target.value })}>
                  {saleTypes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
            </>
          )}

          {isPerdido && (
            <Field label="Motivo de pérdida">
              <select className={s.contactInput} value={form.lossReason ?? ""} onChange={(e) => onChange({ lossReason: e.target.value || null })}>
                <option value="">Sin seleccionar</option>
                {lossReasons.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
          )}

          <div>
            <div className="mb-1.5 text-[10px] font-medium text-muted-foreground">Tags de verbalización</div>
            <div className="flex flex-wrap gap-1.5">
              {verbTags.map((o) => {
                const active = activeTags.has(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => onToggleTag(o.value)}
                    className={active ? s.tagActive : s.tagInactive}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Field label="Verbalización textual">
            <textarea
              className={s.contactTextarea}
              placeholder="Pega frases exactas del cliente, una por línea…"
              aria-label="Verbalización textual"
              value={form.verbalizationText ?? ""}
              onChange={(e) => onChange({ verbalizationText: e.target.value || null })}
            />
          </Field>

          <button type="button" onClick={onSave} disabled={saving} className={s.contactSave}>
            {saved ? (
              <><CheckCircle size={16} className="text-foreground" /><span className="text-foreground">Guardado</span></>
            ) : (
              <><Save size={16} />{saving ? "Guardando…" : "Guardar análisis"}</>
            )}
          </button>
        </div>
      )}
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <div className="mb-1 text-[10px] font-medium text-muted-foreground">{label}</div>
    {children}
  </div>
);
