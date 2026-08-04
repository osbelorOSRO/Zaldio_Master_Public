import type { ReactNode } from "react";

interface EmptyStateProps {
  children: ReactNode;
  className?: string;
}

export function EmptyState({
  children,
  className = "py-8 text-center text-sm text-muted-foreground",
}: EmptyStateProps) {
  return <p className={className}>{children}</p>;
}
