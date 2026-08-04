import React, { useState } from "react";
import { Table2 } from "lucide-react";
import { TableDrawer } from "./TableDrawer";
import type { SemanalRow } from "@/services/estadisticas.service";

interface Props { semanal: SemanalRow[]; loading: boolean }

export const SemanalPanel: React.FC<Props> = ({ semanal, loading }) => {
  const [drawer, setDrawer] = useState(false);
  const max = Math.max(...semanal.map((s) => s.threads_distintos), 1);

  const tableRows = semanal.map((s) => ({
    "Semana inicio": s.semana_inicio,
    "Semana fin": s.semana_fin,
    "Threads únicos": s.threads_distintos,
    "Mensajes entrantes": s.mensajes_entrantes,
    "Mensajes salientes": s.mensajes_salientes,
  }));

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Actividad semanal</p>
          <h3 className="text-base font-semibold text-foreground">Threads únicos por semana</h3>
        </div>
        <button type="button" onClick={() => setDrawer(true)} className="text-muted-foreground hover:text-foreground" title="Ver tabla" aria-label="Ver tabla">
          <Table2 className="h-4 w-4" />
        </button>
      </div>

      {loading && <p className="text-sm text-muted-foreground py-8 text-center">Cargando...</p>}

      {!loading && semanal.length === 0 && (
        <p className="text-sm text-muted-foreground py-8 text-center">Sin datos en el período</p>
      )}

      {!loading && semanal.length > 0 && (
        <div className="flex h-48 items-end gap-1.5 overflow-x-auto">
          {semanal.map((s) => {
            const h = `${Math.max((s.threads_distintos / max) * 100, s.threads_distintos > 0 ? 10 : 3)}%`;
            return (
              <div key={s.semana_inicio} className="flex h-full min-w-[52px] flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-bold text-foreground">{s.threads_distintos}</span>
                <div className="flex h-36 w-full items-end rounded-lg bg-muted px-1">
                  <div className="w-full rounded-t-lg bg-primary transition-[height]" style={{ height: h }} />
                </div>
                <span className="text-center text-[10px] text-muted-foreground">{s.semana_inicio.slice(5)}</span>
              </div>
            );
          })}
        </div>
      )}

      <TableDrawer
        title="Actividad semanal"
        open={drawer}
        onClose={() => setDrawer(false)}
        columns={["Semana inicio", "Semana fin", "Threads únicos", "Mensajes entrantes", "Mensajes salientes"]}
        rows={tableRows}
      />
    </div>
  );
};
