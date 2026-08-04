import { useState } from "react";
import { Save, X } from "lucide-react";
import { TIPO_OPTIONS, type CreateOfferInput } from "@/types/offers";
import { inp, lbl } from "../shared";

export function OfferModal({
  initial,
  isEdit,
  onSave,
  onClose,
  saving,
}: {
  initial: CreateOfferInput;
  isEdit: boolean;
  onSave: (data: CreateOfferInput) => void;
  onClose: () => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<CreateOfferInput>(initial);
  const f = (key: keyof CreateOfferInput, value: unknown) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl">
        <button aria-label="Cerrar oferta" type="button" onClick={onClose} className="absolute right-4 top-4 text-muted-foreground hover:text-foreground">
          <X size={16} />
        </button>
        <h2 className="mb-4 text-sm font-black uppercase tracking-[0.3em] text-primary">
          {isEdit ? "Editar Oferta" : "Nueva Oferta"}
        </h2>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={lbl} htmlFor="offer-1">codigo *</label>
            <input id="offer-1" className={inp} value={form.codigo} onChange={(e) => f("codigo", e.target.value)} disabled={isEdit} />
          </div>

          <div>
            <label className={lbl} htmlFor="offer-2">tipo</label>
            <select id="offer-2" className={inp} value={form.tipo ?? ""} onChange={(e) => f("tipo", e.target.value || null)}>
              <option value="">— ninguno —</option>
              {TIPO_OPTIONS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>

          <div className="col-span-2">
            <label className={lbl} htmlFor="offer-3">nombre</label>
            <input id="offer-3" className={inp} value={form.nombre ?? ""} onChange={(e) => f("nombre", e.target.value || null)} />
          </div>

          <div>
            <label className={lbl} htmlFor="offer-4">precio_base</label>
            <input id="offer-4" type="number" className={inp} value={form.precio_base ?? ""} onChange={(e) => f("precio_base", e.target.value ? Number(e.target.value) : null)} />
          </div>

          <div>
            <label className={lbl} htmlFor="offer-5">precio_normal</label>
            <input id="offer-5" type="number" className={inp} value={form.precio_normal ?? ""} onChange={(e) => f("precio_normal", e.target.value ? Number(e.target.value) : null)} />
          </div>

          <div>
            <label className={lbl} htmlFor="offer-6">duracion_precio</label>
            <input id="offer-6" className={inp} value={form.duracion_precio ?? ""} onChange={(e) => f("duracion_precio", e.target.value || null)} />
          </div>

          <label className="flex items-center gap-2 self-end pb-1 text-xs text-secondary-foreground cursor-pointer">
            <input type="checkbox" checked={form.precio_unico ?? false} onChange={(e) => f("precio_unico", e.target.checked)} />
            precio_unico
          </label>

          <div>
            <label className={lbl} htmlFor="offer-7">lineas</label>
            <input id="offer-7" type="number" className={inp} value={form.lineas ?? ""} onChange={(e) => f("lineas", e.target.value ? Number(e.target.value) : null)} />
          </div>

          <div>
            <label className={lbl} htmlFor="offer-8">gigas</label>
            <input id="offer-8" type="number" className={inp} value={form.gigas ?? ""} onChange={(e) => f("gigas", e.target.value ? Number(e.target.value) : null)} />
          </div>

          <div>
            <label className={lbl} htmlFor="offer-9">minutos</label>
            <input id="offer-9" className={inp} value={form.minutos ?? ""} onChange={(e) => f("minutos", e.target.value || null)} />
          </div>

          <div>
            <label className={lbl} htmlFor="offer-10">roaming</label>
            <input id="offer-10" className={inp} value={form.roaming ?? ""} onChange={(e) => f("roaming", e.target.value || null)} />
          </div>

          <div className="col-span-2">
            <label className={lbl} htmlFor="offer-11">url_archivo</label>
            <input id="offer-11" className={inp} value={form.url_archivo ?? ""} onChange={(e) => f("url_archivo", e.target.value || null)} />
          </div>

          <div className="col-span-2 flex items-center gap-6 flex-wrap">
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.aplica_alta ?? false} onChange={(e) => f("aplica_alta", e.target.checked)} />
              aplica_alta
            </label>
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.aplica_salta ?? false} onChange={(e) => f("aplica_salta", e.target.checked)} />
              aplica_salta
            </label>
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.aplica_post_a_post ?? false} onChange={(e) => f("aplica_post_a_post", e.target.checked)} />
              aplica_post_a_post
            </label>
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.aplica_pre_a_post ?? false} onChange={(e) => f("aplica_pre_a_post", e.target.checked)} />
              aplica_pre_a_post
            </label>
            <label className="flex items-center gap-2 text-xs text-secondary-foreground cursor-pointer">
              <input type="checkbox" checked={form.tiene_redes_libres ?? false} onChange={(e) => f("tiene_redes_libres", e.target.checked)} />
              tiene_redes_libres
            </label>
          </div>

          <div className="col-span-2">
            <label className={lbl} htmlFor="offer-12">descripcion</label>
            <textarea id="offer-12" className={inp + " min-h-[80px]"} value={form.descripcion ?? ""} onChange={(e) => f("descripcion", e.target.value || null)} />
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded border border-border px-4 py-1.5 text-xs text-muted-foreground hover:text-foreground">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onSave(form)}
            disabled={saving || !form.codigo}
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
