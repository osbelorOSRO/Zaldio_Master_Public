interface Props {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  loading: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function LeadsPagination({ page, totalPages, total, pageSize, loading, onPrev, onNext }: Props) {
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3">
      <p className="text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">
          {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}
        </span>
        {" "}de{" "}
        <span className="font-semibold text-foreground">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPrev}
          disabled={page <= 1 || loading}
          className="h-8 rounded-md border border-border px-3 text-sm font-medium text-foreground transition hover:bg-card disabled:cursor-not-allowed disabled:opacity-40"
        >
          Anterior
        </button>
        <span className="text-sm text-muted-foreground">{page} / {totalPages}</span>
        <button
          type="button"
          onClick={onNext}
          disabled={page >= totalPages || loading}
          className="h-8 rounded-md border border-border px-3 text-sm font-medium text-foreground transition hover:bg-card disabled:cursor-not-allowed disabled:opacity-40"
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}
