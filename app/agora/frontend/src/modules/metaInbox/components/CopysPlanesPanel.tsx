import React, { useState } from "react";
import { ChevronDown, ChevronUp, Clipboard, FileText, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";
import { s } from "../styles";

type Plan = {
  codigo: string;
  nombre: string | null;
  descripcion: string | null;
  precio_base: string | null;
  precio_normal: string | null;
  lineas: number | null;
  precio_unico: boolean;
};

function formatPrecio(v: string | null): string {
  if (!v) return "";
  return `$${Number(v).toLocaleString("es-CL")}`;
}

function generarCopy(p: Plan): string {
  const nombre = p.nombre?.replace(/^(Plan 5G Libre) (\d+ GB)$/, "$1 — $2") ?? p.nombre ?? "";
  const desc = p.descripcion?.trim() ?? "";
  const multilinea = (p.lineas ?? 0) > 1;
  const intro = multilinea ? `¡Mira lo que tengo para tus ${p.lineas} líneas!` : "¡Mira lo que tengo para ti!";
  const porLinea = multilinea ? " cada una" : "";
  const precio = p.precio_unico
    ? `💰 ${formatPrecio(p.precio_base)}/mes${porLinea} para siempre`
    : `💰 ${formatPrecio(p.precio_base)}/mes${porLinea} los primeros 12 meses (después ${formatPrecio(p.precio_normal)}/mes${porLinea})`;
  return [intro, `📱 ${nombre}`, desc, precio, "¿Seguimos con esta oferta?"]
    .filter(Boolean)
    .join("\n");
}

export const CopysPlanesPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const { data: planes = [] } = useQuery<Plan[]>({
    queryKey: ["offers", "list"],
    queryFn: async () => {
      try {
        const response = await apiClient.get<Plan[]>(`${env.apiUrl}/api/panel/offers`);
        return Array.isArray(response.data) ? response.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60_000,
    enabled: open,
  });

  const plan = planes.find((p) => p.codigo === selected) ?? null;
  const copy = plan ? generarCopy(plan) : null;

  const handleCopy = () => {
    if (!copy) return;
    navigator.clipboard.writeText(copy).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className="border-t border-border pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <FileText size={13} />
          Copys planes
        </span>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>

      {open && (
        <div className="mt-2 flex flex-col gap-2">
          <select aria-label="Seleccionar copy o plan"
            className={s.contactInput}
            value={selected}
            onChange={(e) => { setSelected(e.target.value); setCopied(false); }}
          >
            <option value="">Seleccionar plan…</option>
            {planes.map((p) => {
              const parts = [p.codigo, p.nombre, p.precio_base, p.lineas != null ? String(p.lineas) : null].filter(Boolean);
              return (
                <option key={p.codigo} value={p.codigo}>{parts.join("-")}</option>
              );
            })}
          </select>

          {copy && (
            <div className="rounded-md border border-border bg-card p-3 flex flex-col gap-2">
              <p className="text-xs text-foreground whitespace-pre-line leading-relaxed">{copy}</p>
              <div className="flex justify-end gap-2">
                <button aria-label="Copiar"
                  type="button"
                  onClick={handleCopy}
                  title="Copiar"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Clipboard size={14} className={copied ? "text-primary" : ""} />
                </button>
                <button aria-label="Cerrar copy o plan"
                  type="button"
                  onClick={() => { setSelected(""); setCopied(false); }}
                  title="Cerrar"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
