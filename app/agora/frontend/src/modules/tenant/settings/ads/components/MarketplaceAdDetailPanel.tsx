import React from "react";
import { UsersRound } from "lucide-react";
import type { FcaMarketplaceLeadRow, FcaMarketplaceLeadStatsItem } from "@/types/metaInbox";
import { formatDate } from "../utils";
import { AdPagination } from "./AdPagination";

interface Props {
  current: FcaMarketplaceLeadStatsItem;
  currentLeads: FcaMarketplaceLeadRow[];
  page: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

export const MarketplaceAdDetailPanel: React.FC<Props> = ({ current, currentLeads, page, total, onPrev, onNext }) => (
  <section className="flex min-w-0 flex-col gap-5">

    {/* Paginación */}
    <AdPagination
      page={page}
      total={total}
      onPrev={onPrev}
      onNext={onNext}
      prevLabel="Anuncio anterior de Facebook"
      nextLabel="Anuncio siguiente de Facebook"
    />

    {/* Stats del artículo — inline */}
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-border pb-5">
      <div>
        <p className="flex items-center gap-1 text-xs text-muted-foreground"><UsersRound size={12} /> Únicos</p>
        <p className="mt-0.5 text-4xl font-black text-foreground">{current.uniqueSessions}</p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Mensajes</p>
        <p className="mt-0.5 text-4xl font-black text-foreground">{current.seenCount}</p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Primera vista</p>
        <p className="mt-0.5 text-sm font-semibold text-foreground">{formatDate(current.firstSeenAt)}</p>
      </div>
    </div>

    {/* Lista de conversaciones */}
    <div className="min-h-0 rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-xs font-medium text-muted-foreground">Conversaciones asociadas</h3>
      </div>
      <div className="max-h-[320px] overflow-auto divide-y divide-border">
        {currentLeads.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">Sin conversaciones para este artículo.</p>
        )}
        {currentLeads.map((lead) => (
          <div key={`${lead.sourceId}-${lead.sessionId}`} className="p-4">
            <div className="flex flex-col gap-1.5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <p className="break-all font-mono text-xs text-muted-foreground">{lead.actorExternalId || "sin actor"}</p>
                <p className="mt-1 truncate text-sm text-foreground">{lead.firstMessageText || "(sin texto inicial)"}</p>
              </div>
              <p className="shrink-0 text-xs text-muted-foreground">{formatDate(lead.firstSeenAt)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  </section>
);
