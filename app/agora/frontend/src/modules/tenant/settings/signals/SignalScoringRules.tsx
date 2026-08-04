import { useEffect, useMemo, useRef, useState } from "react";
import { Pencil, Save, Search, X } from "lucide-react";
import { obtenerSignalScoringRules, actualizarSignalDelta } from "@/modules/tenant/settings/services/settingsService";
import type { SignalScoringRule } from "@/modules/tenant/settings/types/settings";
import { useColumnVisibility } from "@/hooks/useColumnVisibility";
import { ColumnPicker } from "@/components/ColumnPicker";

const INPUT_CLS = "w-24 bg-transparent border border-border rounded px-2 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

const POLARITY_CONFIG = {
  POSITIVE: { label: "Positiva", color: "text-foreground" },
  NEGATIVE: { label: "Negativa", color: "text-foreground"     },
  NONE:     { label: "Neutral",  color: "text-muted-foreground" },
};

const COLUMNS = [
  { key: "signal_type", label: "Tipo de señal", locked: true },
  { key: "polarity",    label: "Polaridad",      locked: false },
  { key: "delta",       label: "Delta",           locked: false },
  { key: "description", label: "Descripción",     locked: false },
  { key: "acciones",    label: "Acciones",        locked: true },
] as const;
type ColKey = (typeof COLUMNS)[number]["key"];

const DEFAULT_COLS: Record<ColKey, boolean> = {
  signal_type: true, polarity: true, delta: true, description: true, acciones: true,
};

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const hasText = (text: string, query: string) => text.includes(query);

export default function SignalScoringRules() {
  const [rules, setRules]           = useState<SignalScoringRule[]>([]);
  const [editandoId, setEditandoId]  = useState<string | null>(null);
  const [valorEdit, setValorEdit]    = useState<string>("");
  const [guardando, setGuardando]    = useState(false);
  const [search, setSearch]          = useState("");
  const deltaInputRef = useRef<HTMLInputElement>(null);

  const { vis, colVisible, toggleCol, resetCols, showPicker, setShowPicker, pickerRef } =
    useColumnVisibility<ColKey>("cols_signals_v1", DEFAULT_COLS);

  useEffect(() => { cargar(); }, []);

  useEffect(() => {
    if (editandoId) deltaInputRef.current?.focus();
  }, [editandoId]);

  const cargar = async () => {
    setRules(await obtenerSignalScoringRules());
  };

  const iniciarEdicion = (rule: SignalScoringRule) => {
    setEditandoId(rule.id);
    setValorEdit(rule.delta);
  };

  const cancelar = () => { setEditandoId(null); setValorEdit(""); };

  const guardar = async (id: string) => {
    const num = parseFloat(valorEdit);
    if (isNaN(num)) return;
    setGuardando(true);
    try {
      const updated = await actualizarSignalDelta(id, num);
      setRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
      setEditandoId(null);
    } finally {
      setGuardando(false);
    }
  };

  const filteredRules = useMemo(() => {
    const q = norm(search.trim());
    if (!q) return rules;
    return rules.filter(
      (r) => hasText(norm(r.signal_type), q) || hasText(norm(r.description ?? ""), q),
    );
  }, [rules, search]);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Señales de puntuación</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Deltas de score por tipo de señal detectada en conversaciones.
        </p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar señal o descripción..."
            aria-label="Buscar señal o descripción"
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

      <div className="overflow-x-auto rounded-2xl border border-border bg-card scrollbar-custom">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {vis("signal_type") && <th className="px-4 py-3">Tipo de señal</th>}
              {vis("polarity")    && <th className="px-4 py-3">Polaridad</th>}
              {vis("delta")       && <th className="px-4 py-3">Delta</th>}
              {vis("description") && <th className="px-4 py-3">Descripción</th>}
              {vis("acciones")    && <th className="px-4 py-3" aria-label="Acciones"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredRules.map((rule) => {
              const editando = editandoId === rule.id;
              const pol = POLARITY_CONFIG[rule.polarity];
              const deltaNum = parseFloat(rule.delta);
              return (
                <tr key={rule.id} className="transition hover:bg-muted/30">
                  {vis("signal_type") && (
                    <td className="px-4 py-3 font-mono text-xs text-foreground">{rule.signal_type}</td>
                  )}

                  {vis("polarity") && (
                    <td className="px-4 py-3">
                      <span className={`text-xs font-semibold ${pol.color}`}>{pol.label}</span>
                    </td>
                  )}

                  {vis("delta") && (
                    <td className="px-4 py-3">
                      {editando ? (
                        <input
                          ref={deltaInputRef}
                          type="number"
                          aria-label="Delta"
                          className={INPUT_CLS}
                          value={valorEdit}
                          onChange={(e) => setValorEdit(e.target.value)}
                        />
                      ) : (
                        <span className={`font-mono font-semibold ${deltaNum === 0 ? "text-muted-foreground" : "text-foreground"}`}>
                          {deltaNum > 0 ? `+${rule.delta}` : rule.delta}
                        </span>
                      )}
                    </td>
                  )}

                  {vis("description") && (
                    <td className="px-4 py-3 text-xs text-muted-foreground">{rule.description ?? "—"}</td>
                  )}

                  {vis("acciones") && (
                    <td className="px-4 py-3">
                      {editando ? (
                        <div className="flex items-center gap-2">
                          <button aria-label="Guardar señal"
                            type="button"
                            onClick={() => guardar(rule.id)}
                            disabled={guardando}
                            title="Guardar"
                            className="text-muted-foreground hover:text-foreground transition"
                          >
                            <Save size={16} />
                          </button>
                          <button aria-label="Cancelar" type="button" onClick={cancelar} title="Cancelar" className="text-muted-foreground hover:text-foreground transition">
                            <X size={16} />
                          </button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => iniciarEdicion(rule)} title="Editar" aria-label="Editar" className="text-muted-foreground hover:text-foreground transition">
                          <Pencil size={15} />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground">Total: {rules.length} señal{rules.length !== 1 ? "es" : ""}</p>
    </section>
  );
}
