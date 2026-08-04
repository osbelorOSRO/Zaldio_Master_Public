import { NavLink } from "react-router-dom";
import { HandCoins, Settings, Users } from "lucide-react";
import { paths } from "@/routing/paths";

const TAB_CLS = "inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors";
const TAB_ACTIVE = "border-primary text-primary";
const TAB_INACTIVE = "border-transparent text-muted-foreground hover:text-foreground";

export function RemunerationsTabs() {
  return (
    <div className="flex border-b border-border">
      <NavLink to={paths.settingsRemunerations} end className={({ isActive }) => `${TAB_CLS} ${isActive ? TAB_ACTIVE : TAB_INACTIVE}`}>
        <HandCoins size={16} /> Liquidaciones
      </NavLink>
      <NavLink to={paths.settingsRemunerationsEmployees} className={({ isActive }) => `${TAB_CLS} ${isActive ? TAB_ACTIVE : TAB_INACTIVE}`}>
        <Users size={16} /> Colaboradores
      </NavLink>
      <NavLink to={paths.settingsRemunerationsConfig} className={({ isActive }) => `${TAB_CLS} ${isActive ? TAB_ACTIVE : TAB_INACTIVE}`}>
        <Settings size={16} /> Configuración
      </NavLink>
    </div>
  );
}
