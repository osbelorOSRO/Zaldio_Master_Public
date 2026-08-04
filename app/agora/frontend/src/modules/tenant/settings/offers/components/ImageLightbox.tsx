import { X } from "lucide-react";

export function ImageLightbox({
  url,
  nombre,
  onClose,
}: {
  url: string;
  nombre: string | null;
  onClose: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Cerrar"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClose();
        }
      }}
    >
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- solo detiene la propagacion del click al backdrop, no ejecuta ninguna accion propia */}
      <div
        className="relative max-w-lg w-full mx-4 rounded-xl border border-border bg-card p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button aria-label="Cerrar vista previa"
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 rounded-full bg-muted p-1 text-muted-foreground hover:text-foreground"
        >
          <X size={16} />
        </button>
        {nombre && (
          <p className="mb-3 text-xs font-semibold text-secondary-foreground">{nombre}</p>
        )}
        <img
          src={url}
          alt={nombre ?? ""}
          className="w-full rounded-lg object-contain max-h-[70vh]"
        />
      </div>
    </div>
  );
}
