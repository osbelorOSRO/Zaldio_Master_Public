import React, { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, ToggleLeft, ToggleRight, ChevronDown, ChevronUp } from "lucide-react";
import apiClient, { getErrorMessage } from "@/lib/apiClient";
import { env } from "@/lib/env";
import { s } from "@/modules/metaInbox/styles";

type CatalogOption = {
  id: string;
  category: string;
  value: string;
  label: string;
  sortOrder: number;
  active: boolean;
};

const CATEGORY_LABELS: Record<string, string> = {
  customer_type:     "Tipo de cliente",
  purchase_intent:   "Intención de contratación",
  sale_type:         "Modalidad de venta",
  loss_reason:       "Motivos de pérdida",
  verbalization_tag: "Tags de verbalización",
};

const API = `${env.apiUrl}/api/panel/threads/lead-catalog`;

async function fetchAll(): Promise<CatalogOption[]> {
  try {
    const response = await apiClient.get<CatalogOption[]>(API);
    return response.data ?? [];
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error cargando catálogo"));
  }
}

async function createOption(body: { category: string; value: string; label: string; sortOrder: number }): Promise<CatalogOption> {
  try {
    const response = await apiClient.post<CatalogOption>(API, body);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error creando opción"));
  }
}

async function toggleActive(id: string, active: boolean): Promise<CatalogOption> {
  try {
    const response = await apiClient.patch<CatalogOption>(`${API}/${id}`, { active });
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error actualizando opción"));
  }
}

export default function LeadCatalogPage() {
  const qc = useQueryClient();
  const { data: options = [], isLoading } = useQuery({ queryKey: ["leadCatalog", "all"], queryFn: fetchAll });

  const grouped = options.reduce<Record<string, CatalogOption[]>>((acc, o) => {
    (acc[o.category] ??= []).push(o);
    return acc;
  }, {});

  const { mutate: toggle } = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => toggleActive(id, active),
    onSuccess: (updated) => {
      qc.setQueryData(["leadCatalog", "all"], (old: CatalogOption[] = []) =>
        old.map((o) => (o.id === updated.id ? updated : o)),
      );
      qc.invalidateQueries({ queryKey: ["leadCatalog"] });
    },
  });

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Cargando catálogo…</div>;

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Catálogo de listas de ventas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Gestiona las opciones de cada lista del formulario de análisis de venta. Puedes agregar nuevas opciones o desactivar las existentes sin eliminarlas.
        </p>
      </div>

      {Object.entries(CATEGORY_LABELS).map(([category, title]) => (
        <CategorySection
          key={category}
          category={category}
          title={title}
          options={(grouped[category] ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))}
          onToggle={(id, active) => toggle({ id, active })}
          onCreated={(opt) => {
            qc.setQueryData(["leadCatalog", "all"], (old: CatalogOption[] = []) => [...old, opt]);
            qc.invalidateQueries({ queryKey: ["leadCatalog"] });
          }}
        />
      ))}
    </section>
  );
}

function CategorySection({
  category,
  title,
  options,
  onToggle,
  onCreated,
}: {
  category: string;
  title: string;
  options: CatalogOption[];
  onToggle: (id: string, active: boolean) => void;
  onCreated: (opt: CatalogOption) => void;
}) {
  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newValue, setNewValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const newLabelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding) newLabelRef.current?.focus();
  }, [adding]);

  const handleAdd = async () => {
    const label = newLabel.trim();
    const value = newValue.trim() || label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    if (!label) return;
    setSaving(true);
    setError(null);
    try {
      const maxOrder = options.reduce((m, o) => Math.max(m, o.sortOrder), 0);
      const opt = await createOption({ category, value, label, sortOrder: maxOrder + 1 });
      onCreated(opt);
      setNewLabel("");
      setNewValue("");
      setAdding(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="text-sm font-bold text-foreground">{title}</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {options.length} opciones
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {open && (
        <div className="border-t border-border px-4 pb-4 pt-3 space-y-1">
          {options.map((opt) => (
            <div key={opt.id} className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-input">
              <div>
                <span className={`text-sm ${opt.active ? "text-foreground" : "text-muted-foreground line-through"}`}>
                  {opt.label}
                </span>
                <span className="ml-2 text-[10px] text-muted-foreground opacity-60">{opt.value}</span>
              </div>
              <button aria-label="Activar o desactivar opción"
                type="button"
                onClick={() => onToggle(opt.id, !opt.active)}
                title={opt.active ? "Desactivar" : "Activar"}
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                {opt.active ? <ToggleRight size={20} className="text-primary" /> : <ToggleLeft size={20} />}
              </button>
            </div>
          ))}

          {adding ? (
            <div className="mt-3 space-y-2 rounded-md border border-border bg-input p-3">
              <input
                ref={newLabelRef}
                placeholder="Etiqueta (ej: No tenía documentos)"
                aria-label="Etiqueta"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className={s.catalogInput}
              />
              <input
                placeholder={`Valor interno (auto: ${newLabel.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "") || "..."})`}
                aria-label="Valor interno"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                className={s.catalogInput}
              />
              {error && <p className="text-xs text-destructive">{error}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={saving || !newLabel.trim()}
                  className="flex-1 rounded-md bg-primary px-3 py-1.5 text-sm font-bold text-background disabled:opacity-50"
                >
                  {saving ? "Guardando…" : "Agregar"}
                </button>
                <button
                  type="button"
                  onClick={() => { setAdding(false); setNewLabel(""); setNewValue(""); setError(null); }}
                  className="rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              <Plus size={13} />
              Agregar opción
            </button>
          )}
        </div>
      )}
    </div>
  );
}
