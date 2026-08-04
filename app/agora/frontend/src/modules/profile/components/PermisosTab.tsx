import { useSession } from "@/context/SessionContext";

export function PermisosTab({ rol }: { rol: string }) {
  const { user } = useSession();
  const features = user?.features;

  const items: [string, boolean][] = [
    ["Contacts / Threads / Ads WA", !!features?.conversations],
    ["Reportes CSV",                 !!features?.reports],
    ["Ajustes y config.",            !!features?.settings],
    ["Vista bot WA",                 !!features?.botView],
    ["Control bot WA",               !!features?.botControl],
    ["Control agenda",               !!features?.scheduleControl],
    ...(features?.superadmin ? ([["Stages / Offers / Integrations", true]] as [string, boolean][]) : []),
  ];

  return (
    <div className="space-y-3">
      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Accesos del rol <span className="text-primary capitalize">{rol}</span></p>
      <div className="divide-y divide-border">
        {items.map(([label, active]) => (
          <div key={String(label)} className="flex items-center justify-between py-3">
            <span className="text-sm text-foreground">{label}</span>
            <span className={`rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] ${active ? "bg-primary/10 text-primary border border-primary/30" : "bg-muted text-muted-foreground"}`}>
              {active ? "Activo" : "No"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
