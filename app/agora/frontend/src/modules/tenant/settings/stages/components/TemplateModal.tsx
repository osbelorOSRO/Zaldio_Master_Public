import { useState } from "react";
import { Save, X } from "lucide-react";
import {
  ACCION_OPTIONS,
  DECISION_OPTIONS,
  MODO_DEFAULT_OPTIONS,
  THREAD_FLOW_OPTIONS,
  type CreateStageTemplateInput,
} from "@/types/stageTemplates";
import { inp, lbl } from "../shared";

export function TemplateModal({
  initial,
  onSave,
  onClose,
  saving,
}: {
  initial: CreateStageTemplateInput;
  onSave: (data: CreateStageTemplateInput) => void;
  onClose: () => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<CreateStageTemplateInput>(initial);

  const field = (key: keyof CreateStageTemplateInput, value: unknown) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl">
        <button aria-label="Cerrar etapa" type="button" onClick={onClose} className="absolute right-4 top-4 text-muted-foreground hover:text-foreground">
          <X size={16} />
        </button>
        <h2 className="mb-4 text-sm font-black uppercase tracking-[0.3em] text-primary">
          {initial.stage_actual ? "Editar Template" : "Nuevo Template"}
        </h2>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className={lbl} htmlFor="stage-1">stage_actual *</label>
            <input id="stage-1" className={inp} value={form.stage_actual} onChange={(e) => field("stage_actual", e.target.value)} />
          </div>

          <div>
            <label className={lbl} htmlFor="stage-2">nuevo_stage *</label>
            <input id="stage-2" className={inp} value={form.nuevo_stage} onChange={(e) => field("nuevo_stage", e.target.value)} />
          </div>

          <div>
            <label className={lbl} htmlFor="stage-3">posicion</label>
            <input id="stage-3"
              type="number"
              className={inp}
              value={form.posicion ?? ""}
              onChange={(e) => field("posicion", e.target.value ? Number(e.target.value) : null)}
            />
          </div>

          <div>
            <label className={lbl} htmlFor="stage-4">thread_flow</label>
            <select id="stage-4" className={inp} value={form.thread_flow ?? ""} onChange={(e) => field("thread_flow", e.target.value || null)}>
              <option value="">— null (inicio) —</option>
              {THREAD_FLOW_OPTIONS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>

          <div>
            <label className={lbl} htmlFor="stage-5">flow_order</label>
            <input id="stage-5"
              type="number"
              className={inp}
              placeholder="0, 1, 2…"
              value={form.flow_order ?? ""}
              onChange={(e) => field("flow_order", e.target.value !== "" ? Number(e.target.value) : null)}
            />
          </div>

          <div>
            <label className={lbl} htmlFor="stage-6">decision</label>
            <select id="stage-6" className={inp} value={form.decision ?? ""} onChange={(e) => field("decision", e.target.value || null)}>
              <option value="">— ninguna —</option>
              {DECISION_OPTIONS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>

          <div>
            <label className={lbl} htmlFor="stage-7">accion</label>
            <select id="stage-7" className={inp} value={form.accion ?? ""} onChange={(e) => field("accion", e.target.value || null)}>
              <option value="">— ninguna —</option>
              {ACCION_OPTIONS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>

          <div>
            <label className={lbl} htmlFor="stage-8">modo_default</label>
            <select id="stage-8" className={inp} value={form.modo_default ?? ""} onChange={(e) => field("modo_default", e.target.value || null)}>
              <option value="">— ninguno —</option>
              {MODO_DEFAULT_OPTIONS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>

          <div>
            <label className={lbl} htmlFor="stage-9">stage_route</label>
            <input id="stage-9" className={inp} value={form.stage_route ?? ""} onChange={(e) => field("stage_route", e.target.value || null)} />
          </div>

          <div>
            <label className={lbl} htmlFor="stage-10">dato_esperado</label>
            <input id="stage-10" className={inp} value={form.dato_esperado ?? ""} onChange={(e) => field("dato_esperado", e.target.value || null)} />
          </div>

          <div className="flex items-center gap-4 col-span-2">
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.es_fallback ?? false} onChange={(e) => field("es_fallback", e.target.checked)} />
              es_fallback
            </label>
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.procesa_datos ?? false} onChange={(e) => field("procesa_datos", e.target.checked)} />
              procesa_datos
            </label>
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.activo ?? true} onChange={(e) => field("activo", e.target.checked)} />
              activo
            </label>
            <div className="ml-4 flex items-center gap-2">
              <label className={lbl + " mb-0"} htmlFor="stage-11">factible</label>
              <select id="stage-11"
                className="rounded border border-border bg-input px-2 py-1 text-xs text-foreground"
                value={form.factible === null ? "" : String(form.factible)}
                onChange={(e) => field("factible", e.target.value === "" ? null : e.target.value === "true")}
              >
                <option value="">— null —</option>
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            </div>
          </div>

          <div className="col-span-2">
            <label className={lbl} htmlFor="stage-12">posibles_match *</label>
            <textarea id="stage-12"
              className={inp + " min-h-[80px]"}
              value={form.posibles_match}
              onChange={(e) => field("posibles_match", e.target.value)}
            />
          </div>

          <div className="col-span-2">
            <label className={lbl} htmlFor="stage-13">tipo_respuesta *</label>
            <textarea id="stage-13"
              className={inp + " min-h-[60px]"}
              value={form.tipo_respuesta}
              onChange={(e) => field("tipo_respuesta", e.target.value)}
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded border border-border px-4 py-1.5 text-xs text-muted-foreground hover:text-foreground">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onSave(form)}
            disabled={saving || !form.stage_actual || !form.nuevo_stage || !form.posibles_match || !form.tipo_respuesta}
            className="flex items-center gap-1.5 rounded border border-primary bg-primary/10 px-4 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 disabled:opacity-40"
          >
            <Save size={13} />
            {saving ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
