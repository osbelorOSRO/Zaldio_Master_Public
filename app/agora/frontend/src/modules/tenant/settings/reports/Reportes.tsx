import { useEffect, useMemo, useReducer, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Eye, FileSearch2 } from "lucide-react";
import { ErrorBanner } from "@/components/ErrorBanner";
import {
  descargarReporteCsv,
  listarReportes,
  obtenerReporteJson,
} from "@/modules/tenant/settings/reports/services/reportesService";

type FormState = Record<string, string>;
type PreviewState = {
  rows: Record<string, unknown>[];
  total: number;
  loading: boolean;
  page: number;
  error: string;
};

type PreviewAction =
  | { type: "reset" }
  | { type: "loading" }
  | { type: "success"; rows: Record<string, unknown>[]; total: number }
  | { type: "error"; message: string }
  | { type: "page"; page: number };

const PAGE_SIZE = 25;
const INITIAL_PREVIEW: PreviewState = {
  rows: [],
  total: 0,
  loading: false,
  page: 0,
  error: "",
};

const previewReducer = (state: PreviewState, action: PreviewAction): PreviewState => {
  switch (action.type) {
    case "reset":
      return INITIAL_PREVIEW;
    case "loading":
      return { ...state, loading: true, error: "", page: 0 };
    case "success":
      return { ...state, rows: action.rows, total: action.total, loading: false };
    case "error":
      return { ...state, rows: [], loading: false, error: action.message };
    case "page":
      return { ...state, page: action.page };
  }
};

const inferFieldType = (field: string): "date" | "number" | "text" => {
  if (field === "desde" || field === "hasta") return "date";
  if (field.endsWith("_id")) return "number";
  return "text";
};

const labelize = (value: string) =>
  value
    .replace(/-/g, " ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

const formatCell = (value: unknown): string => {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

export default function Reportes() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState>({});
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState("");

  const [preview, dispatchPreview] = useReducer(previewReducer, INITIAL_PREVIEW);

  const { data: reportes = [], isLoading: loading, isError } = useQuery({
    queryKey: ["reports", "catalog"],
    queryFn: listarReportes,
  });

  const effectiveSelectedId = selectedId ?? reportes[0]?.id ?? null;

  const error = actionError || (isError ? "No se pudo cargar el catálogo de reportes." : "");

  const reporteActual = useMemo(
    () => reportes.find((item) => item.id === effectiveSelectedId) ?? null,
    [reportes, effectiveSelectedId],
  );

  useEffect(() => {
    if (!reporteActual) return;
    setFormState((prev) => {
      const next: FormState = {};
      reporteActual.filtros.forEach((field) => {
        next[field] = prev[field] ?? "";
      });
      return next;
    });
    dispatchPreview({ type: "reset" });
  }, [reporteActual]);

  const filtrosActivos = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(formState).reduce<[string, string][]>((acc, [k, v]) => {
          const trimmed = v.trim();
          if (trimmed.length > 0) acc.push([k, trimmed]);
          return acc;
        }, []),
      ),
    [formState],
  );

  const handleDownload = async () => {
    if (!reporteActual) return;
    setDownloading(true);
    setActionError("");
    try {
      await descargarReporteCsv(reporteActual.id, filtrosActivos);
    } catch {
      setActionError("No se pudo descargar el reporte.");
    } finally {
      setDownloading(false);
    }
  };

  const handlePreview = async () => {
    if (!reporteActual) return;
    dispatchPreview({ type: "loading" });
    try {
      const data = await obtenerReporteJson(reporteActual.id, filtrosActivos);
      const rows = data.rows ?? [];
      dispatchPreview({ type: "success", rows, total: data.total ?? rows.length });
    } catch {
      dispatchPreview({ type: "error", message: "No se pudo obtener la vista previa." });
    }
  };

  const columns = preview.rows.length > 0 ? Object.keys(preview.rows[0]) : [];
  const totalPages = Math.ceil(preview.rows.length / PAGE_SIZE);
  const pageRows = preview.rows.slice(preview.page * PAGE_SIZE, (preview.page + 1) * PAGE_SIZE);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Reportes</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Selecciona un reporte, define filtros, visualiza en pantalla o descarga en CSV.
          Las fechas se muestran en hora de Santiago.
        </p>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Cargando catálogo...</p>}

      <ErrorBanner message={error} className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive" />

      {!loading && reporteActual && (
        <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">

          {/* Sidebar — sin card, solo borde derecho */}
          <aside className="border-r border-border pr-6">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Disponibles
            </p>
            <div className="divide-y divide-border">
              {reportes.map((reporte) => {
                const active = reporte.id === reporteActual.id;
                return (
                  <button
                    key={reporte.id}
                    type="button"
                    onClick={() => setSelectedId(reporte.id)}
                    className={`w-full py-3 text-left transition ${
                      active
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <p className={`text-sm ${active ? "font-semibold" : "font-medium"}`}>
                      {reporte.nombre}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{reporte.id}</p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Detalle del reporte seleccionado */}
          <div className="space-y-6">

            {/* Encabezado + botones */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
              <div>
                <h2 className="text-2xl font-semibold text-foreground">{reporteActual.nombre}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Formatos: {reporteActual.formatos.join(", ").toUpperCase()}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handlePreview}
                  disabled={preview.loading}
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Eye size={15} />
                  {preview.loading ? "Cargando..." : "Vista previa"}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download size={15} />
                  {downloading ? "Generando..." : "Descargar CSV"}
                </button>
              </div>
            </div>

            {/* Filtros */}
            {reporteActual.filtros.length > 0 && (
              <div className="grid gap-4 md:grid-cols-2">
                {reporteActual.filtros.map((field) => (
                  <label key={field} className="flex flex-col gap-1.5 text-sm">
                    <span className="text-muted-foreground">{labelize(field)}</span>
                    <input
                      type={inferFieldType(field)}
                      value={formState[field] ?? ""}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary [color-scheme:dark]"
                      placeholder={`Filtrar por ${labelize(field).toLowerCase()}`}
                    />
                  </label>
                ))}
              </div>
            )}

            {reporteActual.filtros.length === 0 && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <FileSearch2 size={15} />
                Este reporte no requiere filtros obligatorios.
              </p>
            )}

            <ErrorBanner message={preview.error} className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive" />

            {/* Tabla de preview — único contenedor con borde */}
            {preview.rows.length > 0 && (
              <div className="rounded-xl border border-border overflow-x-auto scrollbar-custom">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <span className="text-sm text-muted-foreground">
                    {preview.total} registros
                    {totalPages > 1 && ` · página ${preview.page + 1} de ${totalPages}`}
                  </span>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <button aria-label="Página anterior del reporte"
                        type="button"
                        onClick={() => dispatchPreview({ type: "page", page: Math.max(0, preview.page - 1) })}
                        disabled={preview.page === 0}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:bg-input disabled:opacity-40"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button aria-label="Página siguiente del reporte"
                        type="button"
                        onClick={() => dispatchPreview({ type: "page", page: Math.min(totalPages - 1, preview.page + 1) })}
                        disabled={preview.page >= totalPages - 1}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:bg-input disabled:opacity-40"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-input text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {columns.map((col) => (
                        <th key={col} className="whitespace-nowrap px-3 py-2">
                          {labelize(col)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pageRows.map((row) => {
                      const rowKey = columns.map((col) => formatCell(row[col])).join("|");
                      return (
                        <tr key={rowKey} className="transition hover:bg-input">
                          {columns.map((col) => (
                            <td
                              key={col}
                              className="max-w-[240px] truncate whitespace-nowrap px-3 py-2 text-foreground"
                              title={formatCell(row[col])}
                            >
                              {formatCell(row[col])}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
