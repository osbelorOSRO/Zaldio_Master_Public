import React, { useEffect, useState } from "react";
import { ExternalLink, ImageOff, Store } from "lucide-react";
import type { FcaMarketplaceLeadStatsItem } from "@/types/metaInbox";

interface Props {
  ad: FcaMarketplaceLeadStatsItem;
}

export const MarketplaceAdPreviewCard: React.FC<Props> = ({ ad }) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [ad.imageUrl, ad.sourceId]);

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-input text-xs font-medium text-muted-foreground">
            MKT
          </div>
          <div>
            <div className="text-sm font-bold text-foreground">Marketplace</div>
            <div className="text-xs text-muted-foreground">Artículo de Facebook Marketplace</div>
          </div>
        </div>
      </div>
      <div className="aspect-square bg-muted">
        {ad.imageUrl && !imageFailed ? (
          <img
            src={ad.imageUrl}
            alt={ad.title || "Artículo"}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[url('/topografy_background_orange.svg')] bg-cover bg-center">
            <div className="absolute inset-0 bg-background/55" />
            <div className="relative z-10 flex w-full max-w-[240px] flex-col items-center gap-3 px-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-card/90 text-primary shadow-sm">
                <Store size={26} />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {ad.title || "Artículo de Marketplace"}
                </p>
                <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ImageOff size={12} />
                  <span>Vista previa no disponible</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="space-y-3 p-5">
        <div>
          <p className="text-xs text-muted-foreground">Título</p>
          <h2 className="mt-0.5 text-lg font-black leading-tight text-foreground">{ad.title || "Sin título"}</h2>
        </div>
        {ad.description && (
          <div>
            <p className="text-xs text-muted-foreground">Descripción</p>
            <p className="mt-0.5 text-sm text-foreground">{ad.description}</p>
          </div>
        )}
        <div>
          <p className="text-xs text-muted-foreground">sourceId</p>
          <p className="mt-0.5 break-all font-mono text-xs text-muted-foreground">{ad.sourceId}</p>
        </div>
        {ad.sourceUrl && (
          <a
            href={ad.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline transition-colors"
          >
            Ver en Marketplace <ExternalLink size={13} />
          </a>
        )}
      </div>
    </article>
  );
};
