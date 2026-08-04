import React from "react";
import { X } from "lucide-react";
import type { BulkImportResult } from "@/modules/tenant/settings/ventas/services/salesRecordService";

interface Props {
  result: BulkImportResult;
  onClose: () => void;
}

export const CsvImportBanner: React.FC<Props> = ({ result, onClose }) => {
  const ok = result.errors.length === 0;
  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        ok
          ? "border-border bg-muted text-foreground"
          : "border-destructive/40 bg-destructive/10 text-destructive"
      }`}
    >
      <div className="space-y-1">
        <p className="font-medium">
          {result.inserted} de {result.total} filas importadas correctamente
        </p>
        {result.errors.length > 0 && (
          <ul className="space-y-0.5 text-xs text-destructive">
            {result.errors.map((e) => (
              <li key={e.index}>
                Fila {e.index + 1}: {e.error}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" onClick={onClose} aria-label="Cerrar resultado">
        <X size={14} />
      </button>
    </div>
  );
};
