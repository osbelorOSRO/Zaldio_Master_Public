import { useEffect, useRef, useState } from "react";
import { Pencil, Save, X } from "lucide-react";
import { obtenerTransitionRules, actualizarTransitionThreshold } from "@/modules/tenant/settings/services/settingsService";
import type { TransitionRule } from "@/modules/tenant/settings/types/settings";

const INPUT_CLS = "w-24 bg-transparent border border-border rounded px-2 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

const OPERATOR_LABEL: Record<string, string> = {
  lt: "<", lte: "≤", gt: ">", gte: "≥", eq: "=",
};

const STATE_COLOR: Record<string, string> = {
  QUALIFIED: "text-foreground",
  CHURNED:   "text-foreground",
  BLOCKED:   "text-foreground",
  NEW:       "text-muted-foreground",
};

export default function TransitionRules() {
  const [rules, setRules]         = useState<TransitionRule[]>([]);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [valorEdit, setValorEdit]  = useState<string>("");
  const [guardando, setGuardando]  = useState(false);
  const umbralInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { cargar(); }, []);

  useEffect(() => {
    if (editandoId) umbralInputRef.current?.focus();
  }, [editandoId]);

  const cargar = async () => {
    setRules(await obtenerTransitionRules());
  };

  const iniciarEdicion = (rule: TransitionRule) => {
    setEditandoId(rule.id);
    setValorEdit(rule.score_threshold ?? "");
  };

  const cancelar = () => { setEditandoId(null); setValorEdit(""); };

  const guardar = async (id: string) => {
    const num = parseFloat(valorEdit);
    if (isNaN(num)) return;
    setGuardando(true);
    try {
      const updated = await actualizarTransitionThreshold(id, num);
      setRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
      setEditandoId(null);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Reglas de transición</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Umbrales de score que determinan el estado del actor en el ciclo de vida.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card scrollbar-custom">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3">Prioridad</th>
              <th className="px-4 py-3">Estado destino</th>
              <th className="px-4 py-3">Condición score</th>
              <th className="px-4 py-3">Umbral</th>
              <th className="px-4 py-3">Descripción</th>
              <th className="px-4 py-3" aria-label="Acciones"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rules.map((rule) => {
              const editando = editandoId === rule.id;
              return (
                <tr key={rule.id} className="transition hover:bg-muted/40">
                  <td className="px-4 py-3 text-muted-foreground">{rule.priority}</td>

                  <td className="px-4 py-3">
                    <span className={`font-semibold ${STATE_COLOR[rule.target_state] ?? "text-foreground"}`}>
                      {rule.target_state}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-foreground">
                    {rule.score_operator ? `score ${OPERATOR_LABEL[rule.score_operator]}` : <span className="text-muted-foreground">—</span>}
                  </td>

                  <td className="px-4 py-3">
                    {editando ? (
                      <input
                        ref={umbralInputRef}
                        type="number"
                        aria-label="Umbral"
                        className={INPUT_CLS}
                        value={valorEdit}
                        onChange={(e) => setValorEdit(e.target.value)}
                      />
                    ) : (
                      <span className="font-mono text-foreground">
                        {rule.score_threshold ?? <span className="text-muted-foreground">—</span>}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-xs text-muted-foreground">{rule.description ?? "—"}</td>

                  <td className="px-4 py-3">
                    {editando ? (
                      <div className="flex items-center gap-2">
                        <button aria-label="Guardar transición"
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
                      rule.score_threshold !== null && (
                        <button type="button" onClick={() => iniciarEdicion(rule)} title="Editar" aria-label="Editar" className="text-muted-foreground hover:text-foreground transition">
                          <Pencil size={15} />
                        </button>
                      )
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground">Total: {rules.length} regla{rules.length !== 1 ? "s" : ""}</p>
    </section>
  );
}
