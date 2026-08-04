import React from "react";
import { Download } from "lucide-react";

interface Props {
  showDownload: boolean;
  downloadDisabled: boolean;
  onDownload: () => void;
}

export const AdsHeader: React.FC<Props> = ({ showDownload, downloadDisabled, onDownload }) => (
  <div className="flex items-start justify-between gap-4">
    <div>
      <h1 className="text-3xl font-bold text-foreground">Leads por anuncio</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Leads agrupados por sourceId detectado. El conteo único usa sourceId + sessionId.
      </p>
    </div>
    {showDownload && (
      <button
        type="button"
        onClick={onDownload}
        disabled={downloadDisabled}
        className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Download size={16} />
        Descargar CSV
      </button>
    )}
  </div>
);
