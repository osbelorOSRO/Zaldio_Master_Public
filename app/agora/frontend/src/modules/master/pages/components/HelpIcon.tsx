import { Tooltip } from "@/components/Tooltip";

export function HelpIcon({ label }: { label: string }) {
  return (
    <Tooltip label={label}>
      <span
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-background text-[9px] font-medium italic leading-none text-muted-foreground"
        aria-label={label}
        title={label}
      >
        i
      </span>
    </Tooltip>
  );
}
