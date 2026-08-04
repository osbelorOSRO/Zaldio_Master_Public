import type { Usuario, EstadoUsuario, UsuarioPhoneAccess } from "@/modules/tenant/settings/access/types/usuario";

export type PhoneAccessRow = UsuarioPhoneAccess & { _uiKey: string };

export const newUiKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `row_${Date.now()}_${Math.random().toString(36).slice(2)}`;

export const ESTADO_CONFIG: Record<EstadoUsuario, { label: string; color: string }> = {
  activo:               { label: "Activo",              color: "text-foreground" },
  preregistrado:        { label: "Pendiente registro",  color: "text-foreground"  },
  invitacion_expirada:  { label: "Invitación expirada", color: "text-foreground"  },
  sin_invitacion:       { label: "Sin invitación",      color: "text-muted-foreground" },
  bloqueado:            { label: "Bloqueado",           color: "text-foreground"     },
  reset_contraseña:     { label: "Reset contraseña",   color: "text-foreground"    },
  reset_2fa:            { label: "Reset 2FA",           color: "text-foreground"  },
};

export const INPUT_CLS = "w-full min-w-[80px] bg-transparent border border-border rounded px-2 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
export const SELECT_CLS = "bg-background border border-border rounded px-2 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

export interface ModalToken { titulo: string; token: string; expira: string; }

export const COLUMNS = [
  { key: "id",          label: "ID",          locked: false },
  { key: "username",    label: "Username",    locked: true },
  { key: "nombre",      label: "Nombre",      locked: false },
  { key: "apellido",    label: "Apellido",    locked: false },
  { key: "run",         label: "RUN",         locked: false },
  { key: "telefono",    label: "Teléfono",    locked: false },
  { key: "email",       label: "Email",       locked: false },
  { key: "rol",         label: "Rol",         locked: false },
  { key: "creado_por",  label: "Creado por",  locked: false },
  { key: "estado",      label: "Estado",      locked: false },
  { key: "acciones",    label: "Acciones",    locked: true },
] as const;
export type ColKey = (typeof COLUMNS)[number]["key"];

export const DEFAULT_COLS: Record<ColKey, boolean> = {
  id: true, username: true, nombre: true, apellido: true, run: true,
  telefono: true, email: true, rol: true, creado_por: false, estado: true, acciones: true,
};

export const estaPreregistrado = (u: Usuario) => ["preregistrado", "invitacion_expirada", "sin_invitacion"].includes(u.estado);

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const hasText = (text: string, query: string) => text.includes(query);
