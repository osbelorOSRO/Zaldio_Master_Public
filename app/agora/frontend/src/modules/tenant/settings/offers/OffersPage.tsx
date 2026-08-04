import { useState } from "react";
import { Plus, Search } from "lucide-react";
import type { CreateOfferInput, Offer } from "@/types/offers";
import { useColumnVisibility } from "@/hooks/useColumnVisibility";
import { ColumnPicker } from "@/components/ColumnPicker";
import { ErrorBanner } from "@/components/ErrorBanner";
import { OfferModal } from "./components/OfferModal";
import { OffersTable } from "./components/OffersTable";
import { ImageLightbox } from "./components/ImageLightbox";
import { useOffers } from "./hooks/useOffers";
import { COLUMNS, DEFAULT_COLS, EMPTY_FORM, toEditForm, type ColKey } from "./shared";

export default function OffersPage() {
  const [modal, setModal] = useState<{ isEdit: boolean; row?: Offer } | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; nombre: string | null } | null>(null);

  const {
    loading,
    error,
    saving,
    deleting,
    search,
    setSearch,
    filteredRows,
    rows,
    handleSave,
    handleDelete,
  } = useOffers();

  const { vis, colVisible, toggleCol, resetCols, showPicker, setShowPicker, pickerRef } =
    useColumnVisibility<ColKey>("cols_offers_v1", DEFAULT_COLS);

  const handleSaveModal = async (data: CreateOfferInput) => {
    const ok = await handleSave(data, modal?.isEdit ? (modal.row ?? null) : null);
    if (ok) setModal(null);
  };

  return (
    <section className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Catálogo de ofertas</h1>
          <p className="mt-2 text-sm text-muted-foreground">{rows.length} registros · solo superadmin</p>
        </div>
        <button
          type="button"
          onClick={() => setModal({ isEdit: false })}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-primary bg-primary/10 px-4 py-2.5 text-xs font-bold text-primary transition hover:bg-primary/20"
        >
          <Plus size={14} /> Nueva oferta
        </button>
      </div>

      <ErrorBanner message={error} className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive" />

      <div className="flex items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar oferta..."
            aria-label="Buscar oferta"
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

      <OffersTable
        rows={filteredRows}
        loading={loading}
        vis={vis}
        deleting={deleting}
        onEdit={(row) => setModal({ isEdit: true, row })}
        onDelete={(codigo) => void handleDelete(codigo)}
        onImageOpen={setLightbox}
      />

      {lightbox && (
        <ImageLightbox url={lightbox.url} nombre={lightbox.nombre} onClose={() => setLightbox(null)} />
      )}

      {modal && (
        <OfferModal
          initial={modal.isEdit && modal.row ? toEditForm(modal.row) : { ...EMPTY_FORM }}
          isEdit={modal.isEdit}
          onSave={handleSaveModal}
          onClose={() => setModal(null)}
          saving={saving}
        />
      )}
    </section>
  );
}
