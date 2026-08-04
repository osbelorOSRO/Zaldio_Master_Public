import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";

export function AparienciaTab() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-3">
      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Tema de la interfaz</p>
      <div className="divide-y divide-border">
        {([ ["dark", "Oscuro", Moon], ["light", "Claro", Sun] ] as const).map(([value, label, Icon]) => (
          <label
            key={value}
            className="flex cursor-pointer items-center justify-between py-3.5 select-none"
          >
            <div className="flex items-center gap-3">
              <Icon size={16} className={theme === value ? "text-primary" : "text-muted-foreground"} />
              <span className={`text-sm font-medium ${theme === value ? "text-foreground" : "text-muted-foreground"}`}>
                {label}
              </span>
            </div>
            <input
              type="radio"
              name="theme"
              value={value}
              checked={theme === value}
              onChange={() => setTheme(value)}
              className="accent-primary h-4 w-4 cursor-pointer"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
