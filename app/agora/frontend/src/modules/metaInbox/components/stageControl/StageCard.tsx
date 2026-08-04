import React, { useState } from "react";
import { CheckCircle, Archive, Clock } from "lucide-react";
import type { StageHistoryEntry } from "@/services/stageControl.service";

const STATUS_ICON: Record<string, React.ReactNode> = {
  avanzado:      <CheckCircle size={13} className="text-foreground shrink-0" />,
  nota_guardada: <CheckCircle size={13} className="text-foreground shrink-0" />,
  archivado:     <Archive size={13} className="text-foreground shrink-0" />,
  cerrado:       <CheckCircle size={13} className="text-foreground shrink-0" />,
  pendiente:     <Clock size={13} className="text-muted-foreground shrink-0" />,
};

interface ReadOnlyProps {
  entry: StageHistoryEntry;
}

export const StageCardReadOnly: React.FC<ReadOnlyProps> = ({ entry }) => (
  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs space-y-1">
    <div className="flex items-center gap-1.5 font-medium text-foreground">
      {STATUS_ICON[entry.status] ?? STATUS_ICON.pendiente}
      <span>{entry.stage}</span>
    </div>
    {entry.nota && (
      <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">{entry.nota}</p>
    )}
    {entry.selected_option && (
      <p className="text-muted-foreground">
        <span className="font-medium">Opción elegida:</span> {entry.selected_option}
      </p>
    )}
  </div>
);

interface ActiveProps {
  stage: string;
  nota: string;
  saving: boolean;
  saved: boolean;
  onNoteChange: (v: string) => void;
  onSave: () => void;
}

export const StageCardActive: React.FC<ActiveProps> = ({
  stage,
  nota,
  saving,
  saved,
  onNoteChange,
  onSave,
}) => {
  const [focused, setFocused] = useState(false);

  return (
    <div className="rounded-lg border border-primary/40 bg-card px-3 py-2 text-xs space-y-2">
      <div className="flex items-center gap-1.5 font-medium text-foreground">
        <Clock size={13} className="text-primary shrink-0" />
        <span>{stage}</span>
        <span className="ml-auto text-primary text-[10px] font-semibold uppercase tracking-wide">
          Activa
        </span>
      </div>
      <textarea
        className={`w-full rounded border text-xs bg-input text-foreground placeholder:text-muted-foreground resize-none p-2 leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary transition-colors ${
          focused ? "border-primary" : "border-border"
        }`}
        rows={3}
        placeholder="Escribe un resumen de lo ocurrido en esta etapa…"
        aria-label={`Nota de la etapa ${stage}`}
        value={nota}
        onChange={(e) => onNoteChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <button
        type="button"
        onClick={onSave}
        disabled={saving || !nota.trim()}
        className="flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium bg-primary text-primary-foreground disabled:opacity-40 hover:opacity-90 transition-opacity"
      >
        {saving ? "Guardando…" : saved ? "✓ Guardado" : "Guardar nota"}
      </button>
    </div>
  );
};
