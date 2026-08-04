import { NavLink } from "react-router-dom";
import { useSession } from "@/context/SessionContext";
import { getTenantBottomNavItems } from "@/routing";

export default function BottomNav() {
  const { user } = useSession();
  const ctx = { features: user?.features, permisos: user?.permisos };

  const items = getTenantBottomNavItems(ctx);

  return (
    <nav className="shrink-0 flex h-14 items-stretch border-t border-border bg-background">
      {items.map(({ to, icon: Icon, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors ${
              isActive
                ? "text-primary border-t-2 border-primary"
                : "text-muted-foreground"
            }`
          }
        >
          <Icon size={19} />
          <span className="text-[9px] font-medium">
            {label}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}
