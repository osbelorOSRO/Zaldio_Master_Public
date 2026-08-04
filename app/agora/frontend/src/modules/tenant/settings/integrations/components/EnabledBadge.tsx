export function EnabledBadge({ enabled }: { enabled?: boolean }) {
  return enabled ? (
    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">Habilitada</span>
  ) : (
    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Deshabilitada</span>
  );
}
