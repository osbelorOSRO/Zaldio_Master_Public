import React, { useEffect, useState } from "react";
import { ExternalLink, ImageOff, MessageCircleMore } from "lucide-react";
import type { WhatsappAdLeadStatsItem } from "@/types/metaInbox";

interface Props {
  ad: WhatsappAdLeadStatsItem;
}

export const WhatsappAdPreviewCard: React.FC<Props> = ({ ad }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = ad.originalImageUrl || ad.thumbnailUrl || null;

  useEffect(() => {
    setImageFailed(false);
  }, [ad.originalImageUrl, ad.thumbnailUrl, ad.sourceId]);

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-input text-xs font-medium text-muted-foreground">
            AD
          </div>
          <div>
            <div className="text-sm font-bold text-foreground">llevatuplancl</div>
            <div className="text-xs text-muted-foreground">Anuncio Facebook → WhatsApp</div>
          </div>
        </div>
      </div>
      <div className="aspect-square bg-muted">
        {imageUrl && !imageFailed ? (
          <img
            src={imageUrl}
            alt={ad.title || ad.sourceId}
            className="h-full w-full object-cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[url('/topografy_background_orange.svg')] bg-cover bg-center">
            <div className="absolute inset-0 bg-background/55" />
            <div className="relative z-10 flex w-full max-w-[240px] flex-col items-center gap-3 px-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-card/90 text-primary shadow-sm">
                <MessageCircleMore size={26} />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {ad.title || "Anuncio Facebook → WhatsApp"}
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
        <div>
          <p className="text-xs text-muted-foreground">sourceId</p>
          <p className="mt-0.5 break-all font-mono text-xs text-muted-foreground">{ad.sourceId}</p>
        </div>
        {ad.sourceUrl && (
          <a
            href={ad.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline transition-colors"
          >
            Abrir origen <ExternalLink size={13} />
          </a>
        )}
      </div>
    </article>
  );
};
