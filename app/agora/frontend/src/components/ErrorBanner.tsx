interface ErrorBannerProps {
  message: string | null | undefined;
  className?: string;
}

const DEFAULT_CLASS = "rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive";

/**
 * Banner de error para acciones/formularios (submit, carga de página, etc).
 * No usar para el banner sticky de MetaInbox (`modules/metaInbox/styles.ts`),
 * que es un caso distinto: persistente, full-bleed, sin bordes redondeados.
 */
export function ErrorBanner({ message, className }: ErrorBannerProps) {
  if (!message) return null;
  return <div className={className ?? DEFAULT_CLASS}>{message}</div>;
}
