import React, { useState } from "react";
import { Megaphone, Table2 } from "lucide-react";
import { TableDrawer } from "./TableDrawer";
import type { AnunciosResult } from "@/services/estadisticas.service";

const CANAL_LABELS: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  MARKETPLACE: "Marketplace",
  FANPAGE: "Fanpage",
  INSTAGRAM: "Instagram",
};

interface Props { anuncios: AnunciosResult | null; loading: boolean }

export const AnunciosPanel: React.FC<Props> = ({ anuncios, loading }) => {
  const [drawer, setDrawer] = useState(false);

  const byChannel = anuncios?.by_channel ?? [];
  const tableRows = byChannel.map((c) => ({
    Canal: CANAL_LABELS[c.canal] ?? c.canal,
    Anuncios: c.anuncios,
    Conversaciones: c.conversaciones,
  }));

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Atribución</p>
          <h3 className="text-base font-semibold text-foreground">Anuncios → conversaciones</h3>
        </div>
        <button type="button" onClick={() => setDrawer(true)} className="text-muted-foreground hover:text-foreground" title="Ver tabla" aria-label="Ver tabla">
          <Table2 className="h-4 w-4" />
        </button>
      </div>

      <div className="flex gap-3">
        <div className="flex-1 rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground mb-1">Anuncios distintos</p>
          <p className="text-2xl font-bold text-foreground">
            {loading ? "—" : (anuncios?.total_anuncios ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="flex-1 rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground mb-1">Conversaciones con anuncio</p>
          <p className="text-2xl font-bold text-foreground">
            {loading ? "—" : (anuncios?.total_conversaciones_con_anuncio ?? 0).toLocaleString()}
          </p>
        </div>
      </div>

      {loading && <p className="text-sm text-muted-foreground py-4 text-center">Cargando...</p>}

      {!loading && byChannel.length === 0 && (
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground py-4 text-center">
          <Megaphone className="h-4 w-4" /> Sin anuncios asociados en el período
        </p>
      )}

      {!loading && byChannel.length > 0 && (
        <div className="flex flex-col gap-2">
          {byChannel.map((c) => (
            <div key={c.canal} className="flex items-center justify-between text-sm">
              <span className="text-foreground">{CANAL_LABELS[c.canal] ?? c.canal}</span>
              <span className="text-muted-foreground">
                {c.anuncios} anuncios · {c.conversaciones} conversaciones
              </span>
            </div>
          ))}
        </div>
      )}

      <TableDrawer
        title="Anuncios por canal"
        open={drawer}
        onClose={() => setDrawer(false)}
        columns={["Canal", "Anuncios", "Conversaciones"]}
        rows={tableRows}
      />
    </div>
  );
};
