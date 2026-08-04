import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { useColumnVisibility } from "@/hooks/useColumnVisibility";
import { ColumnPicker } from "@/components/ColumnPicker";
import { ErrorBanner } from "@/components/ErrorBanner";
import type { CreateStageTemplateInput, StageTemplate } from "@/types/stageTemplates";
import { TemplateModal } from "./components/TemplateModal";
import { StageTemplatesTable } from "./components/StageTemplatesTable";
import { useStageTemplates } from "./hooks/useStageTemplates";
import { COLUMNS, DEFAULT_COLS, EMPTY_FORM, toEditForm, type ColKey } from "./shared";

export default function StageTemplatesPage() {
  const [modal, setModal] = useState<{ mode: "create" | "edit"; row?: StageTemplate } | null>(null);

  const {
    rows,
    loading,
    error,
    filter,
    filterInput,
    saving,
    deleting,
    handleFilterChange,
    handleSave,
    handleDelete,
  } = useStageTemplates();

  const { vis, colVisible, toggleCol, resetCols, showPicker, setShowPicker, pickerRef } =
    useColumnVisibility<ColKey>("cols_stages_v1", DEFAULT_COLS);

  const handleSaveModal = async (data: CreateStageTemplateInput) => {
    const ok = await handleSave(data, modal?.mode === "edit" ? (modal.row ?? null) : null);
    if (ok) setModal(null);
  };

  return (
    <section className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Stage Templates</h1>
          <p className="mt-2 text-sm text-muted-foreground">{rows.length} registros · solo superadmin</p>
        </div>
        <button
          type="button"
          onClick={() => setModal({ mode: "create" })}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-primary bg-primary/10 px-4 py-2.5 text-xs font-bold text-primary transition hover:bg-primary/20"
        >
          <Plus size={14} /> Nuevo
        </button>
      </div>

      <ErrorBanner message={error} className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive" />

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            value={filterInput}
            onChange={(e) => handleFilterChange(e.target.value)}
            placeholder="Filtrar por stage_actual..."
            aria-label="Filtrar por stage_actual"
            className="h-9 w-full rounded-lg border border-border bg-input pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition"
          />
        </div>
        <ColumnPicker
          columns={COLUMNS}
          colVisible={colVisible}
          showPicker={showPicker}
          pickerRef={pickerRef}
          onToggle={toggleCol}
          onReset={resetCols}
          onTogglePicker={() => setShowPicker(!showPicker)}
        />
      </div>

      <StageTemplatesTable
        rows={rows}
        loading={loading}
        filter={filter}
        vis={vis}
        deleting={deleting}
        onEdit={(row) => setModal({ mode: "edit", row })}
        onDelete={(id) => void handleDelete(id)}
      />

      {modal && (
        <TemplateModal
          initial={modal.mode === "edit" && modal.row ? toEditForm(modal.row) : { ...EMPTY_FORM }}
          onSave={handleSaveModal}
          onClose={() => setModal(null)}
          saving={saving}
        />
      )}
    </section>
  );
}
