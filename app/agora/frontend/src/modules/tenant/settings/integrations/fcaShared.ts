import { Link2, Settings2 } from "lucide-react";
import type { FcaSession } from "@/services/fcaConfig.service";

export type Tab = "conexion" | "sesion";
export type SessionField = keyof Pick<FcaSession, "display_name" | "fb_user_id" | "fb_user_name" | "app_state">;

export const ENCRYPTED_FIELDS = new Set(["app_state"]);
export const SESSION_KEY_PATTERN = /^[a-z0-9-]+$/;

export const TABS: { key: Tab; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { key: "conexion", label: "Conexión", Icon: Settings2 },
  { key: "sesion",   label: "Sesión",   Icon: Link2 },
];
