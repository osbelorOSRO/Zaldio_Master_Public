import React from "react";
import { X, Download } from "lucide-react";

interface Props {
  title: string;
  open: boolean;
  onClose: () => void;
  columns: string[];
  rows: Record<string, string | number | null>[];
}

function toCsv(columns: string[], rows: Record<string, string | number | null>[]) {
  const header = columns.join(",");
  const body = rows.map((r) =>
    columns.map((c) => {
      const v = r[c] ?? "";
      return typeof v === "string" && v.includes(",") ? `"${v}"` : String(v);
    }).join(",")
  ).join("\n");
  return `${header}\n${body}`;
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const TableDrawer: React.FC<Props> = ({ title, open, onClose, columns, rows }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Cerrar"
        className="absolute inset-0 bg-black opacity-40"
        onClick={onClose}
      />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadCsv(`${title.toLowerCase().replace(/\s+/g, "_")}.csv`, toCsv(columns, rows))}
              className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button aria-label="Cerrar tabla" type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c} className="border-b border-border pb-2 text-left text-xs text-muted-foreground font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={columns.length} className="py-8 text-center text-xs text-muted-foreground">Sin datos</td></tr>
              )}
              {rows.map((row) => {
                const rowKey = columns.map((c) => String(row[c] ?? "")).join("|");
                return (
                  <tr key={rowKey} className="border-b border-border last:border-0">
                    {columns.map((c) => (
                      <td key={c} className="py-2 text-foreground">{row[c] ?? "—"}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
