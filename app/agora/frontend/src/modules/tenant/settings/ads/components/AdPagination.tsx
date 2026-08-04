import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  page: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  prevLabel: string;
  nextLabel: string;
}

export const AdPagination: React.FC<Props> = ({ page, total, onPrev, onNext, prevLabel, nextLabel }) => (
  <div className="flex items-center justify-between border-b border-border pb-3">
    <button
      aria-label={prevLabel}
      type="button"
      onClick={onPrev}
      disabled={page === 0}
      className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-40"
    >
      <ChevronLeft size={16} />
    </button>
    <span className="text-sm text-muted-foreground">{page + 1} / {total}</span>
    <button
      aria-label={nextLabel}
      type="button"
      onClick={onNext}
      disabled={page >= total - 1}
      className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground hover:bg-input transition disabled:cursor-not-allowed disabled:opacity-40"
    >
      <ChevronRight size={16} />
    </button>
  </div>
);
