import { Plus } from "lucide-react";

interface Props {
  total: number;
  showCreateButton: boolean;
  onCreateClick: () => void;
}

export function AgendaHeader({ total, showCreateButton, onCreateClick }: Props) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Contactos conversacionales</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Directorio por canal — {total} en vista actual.
        </p>
      </div>
      {showCreateButton && (
        <button
          type="button"
          onClick={onCreateClick}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-border bg-secondary px-4 text-sm font-medium text-foreground transition hover:bg-card"
        >
          <Plus size={15} />
          Nuevo contacto WhatsApp
        </button>
      )}
    </div>
  );
}
