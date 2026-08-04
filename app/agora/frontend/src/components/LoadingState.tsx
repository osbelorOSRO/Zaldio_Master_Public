interface LoadingStateProps {
  label?: string;
  className?: string;
}

export function LoadingState({
  label = "Cargando...",
  className = "py-8 text-center text-sm text-muted-foreground",
}: LoadingStateProps) {
  return <p className={className}>{label}</p>;
}
