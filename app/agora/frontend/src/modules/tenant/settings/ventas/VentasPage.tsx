import { CirclePlus, Upload } from "lucide-react";
import { useVentasPage } from "@/modules/tenant/settings/ventas/hooks/useVentasPage";
import { PuntosCard } from "@/modules/tenant/settings/ventas/components/PuntosCard";
import { VentasTable } from "@/modules/tenant/settings/ventas/components/VentasTable";
import { CsvImportBanner } from "@/modules/tenant/settings/ventas/components/CsvImportBanner";
import { CatalogoTable } from "@/modules/tenant/settings/ventas/components/CatalogoTable";
import { PreciosTable } from "@/modules/tenant/settings/ventas/components/PreciosTable";
import { RegistrarVentaModal } from "@/modules/tenant/settings/ventas/components/RegistrarVentaModal";
import type { Tab } from "@/modules/tenant/settings/ventas/constants";

const TABS: { key: Tab; label: string }[] = [
  { key: "ventas", label: "Ventas" },
  { key: "catalogo", label: "Catálogo" },
  { key: "precios", label: "Matriz de Precios" },
];

export default function VentasPage() {
  const p = useVentasPage();

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Ventas</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Registro manual de ventas, catálogo de ofertas y matriz de precios.
        </p>
      </div>

      <div className="flex border-b border-border">
        {TABS.map(({ key, label }) => (
          <button
            type="button"
            key={key}
            onClick={() => p.setTab(key)}
            aria-pressed={p.tab === key}
            className={`px-4 py-3 text-sm font-medium border-b-2 -mb-px transition ${
              p.tab === key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {p.tab === "ventas" && (
        <>
          <PuntosCard
            mesNombre={p.mesNombre}
            puntos={p.puntos}
            onPrev={p.goPrev}
            onNext={p.goNext}
          />

          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {p.ventas.length} venta{p.ventas.length !== 1 ? "s" : ""} en {p.mesNombre}
            </p>
            <div className="flex items-center gap-2">
              <input ref={p.csvInputRef} type="file" accept=".csv" className="hidden" onChange={p.handleImportCSV} />
              <button
                type="button"
                onClick={() => p.csvInputRef.current?.click()}
                disabled={p.importando}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition disabled:opacity-50"
              >
                <Upload size={15} />
                {p.importando ? "Importando..." : "Importar CSV"}
              </button>
              <button
                type="button"
                onClick={() => p.setModalVenta(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition"
              >
                <CirclePlus size={15} />
                Registrar venta
              </button>
            </div>
          </div>

          {p.resultadoImport && (
            <CsvImportBanner result={p.resultadoImport} onClose={() => p.setResultadoImport(null)} />
          )}

          <VentasTable
            ventas={p.ventas}
            vendedores={p.vendedores}
            mesNombre={p.mesNombre}
            editandoId={p.editandoVentaId}
            form={p.formVenta}
            onFormChange={(patch) => p.setFormVenta((prev) => ({ ...prev, ...patch }))}
            onEdit={p.handleEditVenta}
            onCancel={p.handleCancelVenta}
            onGuardar={p.handleGuardarVenta}
            onEliminar={p.handleEliminarVenta}
            guardando={p.guardandoVenta}
          />
        </>
      )}

      {p.tab === "catalogo" && (
        <CatalogoTable
          catalogo={p.catalogo}
          editandoId={p.editandoCatId}
          form={p.formCat}
          onFormChange={(patch) => p.setFormCat((prev) => ({ ...prev, ...patch }))}
          onAgregar={p.handleAgregarCat}
          onEdit={p.handleEditCat}
          onCancel={p.handleCancelCat}
          onGuardar={p.handleGuardarCat}
          onEliminar={p.handleEliminarCat}
        />
      )}

      {p.tab === "precios" && (
        <PreciosTable
          precios={p.precios}
          editandoId={p.editandoPrecioId}
          form={p.formPrecio}
          onFormChange={(patch) => p.setFormPrecio((prev) => ({ ...prev, ...patch }))}
          onAgregar={p.handleAgregarPrecio}
          onEdit={p.handleEditPrecio}
          onCancel={p.handleCancelPrecio}
          onGuardar={p.handleGuardarPrecio}
          onEliminar={p.handleEliminarPrecio}
        />
      )}

      {p.modalVenta && (
        <RegistrarVentaModal
          form={p.nuevaVenta}
          vendedores={p.vendedores}
          cargando={p.cargandoVenta}
          onFormChange={(patch) => p.setNuevaVenta((prev) => ({ ...prev, ...patch }))}
          onGuardar={p.handleCrearVenta}
          onClose={() => { p.setModalVenta(false); p.setNuevaVenta({ fecha: "", run: "", full_name: "", phone: "", address: "", city: "", province: "", country: "Chile", contract_number: "", modality: "POST_A_POST", offers_code: "", seller_user_id: null }); }}
        />
      )}
    </section>
  );
}
