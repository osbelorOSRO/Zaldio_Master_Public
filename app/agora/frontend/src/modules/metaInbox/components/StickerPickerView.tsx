import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { fetchStickers } from "@/services/sticker.service";
import { metaInboxKeys } from "../hooks/metaInboxKeys";

interface Props {
  onSend: (url: string) => void;
  onClose: () => void;
}

export const StickerPickerView: React.FC<Props> = ({ onSend, onClose }) => {
  const { data: stickers = [], isLoading: loading } = useQuery({
    queryKey: metaInboxKeys.stickers(),
    queryFn: fetchStickers,
    staleTime: 5 * 60_000,
  });

  return (
    <div className="border-t border-border bg-card px-3 py-2">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Stickers</span>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Cerrar
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 size={20} className="animate-spin text-muted-foreground" />
        </div>
      ) : stickers.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2 text-center">No hay stickers disponibles</p>
      ) : (
        <div className="grid grid-cols-5 gap-1 max-h-[200px] overflow-y-auto">
          {stickers.map((s) => (
            <button
              key={s.name}
              type="button"
              onClick={() => { onSend(s.url); onClose(); }}
              className="rounded-md p-1 hover:bg-accent transition-colors"
              title={s.name}
            >
              <img
                src={s.url}
                alt={s.name}
                className="w-12 h-12 object-contain"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
