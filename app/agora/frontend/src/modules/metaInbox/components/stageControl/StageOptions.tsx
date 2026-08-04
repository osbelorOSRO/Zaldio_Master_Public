import React from "react";
import { ArrowRight, Archive, XCircle, Ban } from "lucide-react";
import type { StageOption } from "@/services/stageControl.service";

interface Props {
  options: StageOption[];
  selected: string | null;
  advancing: boolean;
  onSelect: (nextStage: string) => void;
  onAdvance: () => void;
  onArchive: () => void;
  onClose: () => void;
  closeBlocked?: boolean;
}

export const StageOptions: React.FC<Props> = ({
  options,
  selected,
  advancing,
  onSelect,
  onAdvance,
  onArchive,
  onClose,
  closeBlocked = false,
}) => {
  const normals = options.filter((o) => o.type === "normal");
  const fallbacks = options.filter((o) => o.type === "fallback");

  return (
    <div className="space-y-2 mt-2">
      {options.length > 0 ? (
        <>
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
            Opciones de avance
          </p>
          <div className="space-y-1">
            {normals.map((opt) => (
              <label key={opt.id} className="flex items-center gap-2 cursor-pointer group">
                <input
                  type="radio"
                  name="stage-option"
                  value={opt.next_stage}
                  checked={selected === opt.next_stage}
                  onChange={() => onSelect(opt.next_stage)}
                  className="accent-primary"
                />
                <span className={`text-xs transition-colors ${selected === opt.next_stage ? "text-foreground font-medium" : "text-muted-foreground group-hover:text-foreground"}`}>
                  {opt.label}
                </span>
              </label>
            ))}
            {fallbacks.map((opt) => (
              <label key={opt.id} className="flex items-center gap-2 cursor-pointer group">
                <input
                  type="radio"
                  name="stage-option"
                  value={opt.next_stage}
                  checked={selected === opt.next_stage}
                  onChange={() => onSelect(opt.next_stage)}
                  className="accent-primary"
                />
                <span className={`text-xs italic transition-colors ${selected === opt.next_stage ? "text-foreground font-medium" : "text-muted-foreground group-hover:text-foreground"}`}>
                  {opt.label}
                </span>
              </label>
            ))}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Etapa sin transiciones configuradas.</p>
      )}

      <div className="flex items-center gap-1.5 pt-1">
        {options.length > 0 && (
          <button
            type="button"
            onClick={onAdvance}
            disabled={!selected || advancing}
            className="flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium bg-primary text-primary-foreground disabled:opacity-40 hover:opacity-90 transition-opacity"
          >
            <ArrowRight size={12} />
            {advancing ? "Avanzando…" : "Avanzar"}
          </button>
        )}
        <button
          type="button"
          onClick={onArchive}
          disabled={advancing}
          className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground border border-border hover:border-foreground hover:text-foreground transition-colors"
        >
          <Archive size={12} />
          Archivar
        </button>
        {closeBlocked ? (
          <button
            type="button"
            disabled
            title="Define el resultado del lead (Ganado o Perdido) antes de cerrar"
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] cursor-not-allowed opacity-30 border border-border text-muted-foreground"
          >
            <Ban size={12} />
            Cerrar
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            disabled={advancing}
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground border border-border hover:border-foreground hover:text-foreground transition-colors disabled:opacity-40"
          >
            <XCircle size={12} />
            Cerrar
          </button>
        )}
      </div>
    </div>
  );
};
