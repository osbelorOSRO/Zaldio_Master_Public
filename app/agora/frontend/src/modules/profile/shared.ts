import { Shield, Sun, KeyRound, User } from "lucide-react";

export type Tab = "datos" | "permisos" | "seguridad" | "apariencia";

export const inp = "w-full rounded-xl border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-all";
export const inpSm = "rounded-xl border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-all";
export const primaryAction =
  "w-full rounded-xl border border-primary bg-primary/10 py-2.5 text-sm font-bold text-primary hover:bg-primary/20 disabled:opacity-50 transition-colors";
export const subtlePrimaryAction =
  "flex items-center gap-1 rounded-lg border border-primary bg-primary/10 px-3 py-1 text-xs font-bold text-primary hover:bg-primary/20 disabled:opacity-50 transition-colors";

export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export const DATOS_TAB_ROWS: { label: string; key: "nombre" | "apellido" | "email" | "telefono" }[] = [
  { label: "Nombre", key: "nombre" },
  { label: "Apellido", key: "apellido" },
  { label: "Email", key: "email" },
  { label: "Teléfono", key: "telefono" },
];

export const PROFILE_TABS: { key: Tab; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { key: "datos", label: "Datos", Icon: User },
  { key: "permisos", label: "Permisos", Icon: Shield },
  { key: "seguridad", label: "Seguridad", Icon: KeyRound },
  { key: "apariencia", label: "Tema", Icon: Sun },
];
