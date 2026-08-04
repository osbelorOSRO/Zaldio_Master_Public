import {
  Camera,
  Globe,
  MessageCircle,
  ShoppingBag,
} from "lucide-react";
import type { CreateWhatsappContactInput } from "@/types/metaInbox";

// ── Columnas ──────────────────────────────────────────────────────────────────

export const COLUMNS = [
  { key: "nombre",    label: "Nombre completo", locked: true },
  { key: "telefono",  label: "Teléfono / ID",   locked: false },
  { key: "email",     label: "Email",            locked: false },
  { key: "rut",       label: "RUT",              locked: false },
  { key: "direccion", label: "Dirección",        locked: false },
  { key: "ciudad",    label: "Ciudad",           locked: false },
  { key: "region",    label: "Región",           locked: false },
  { key: "notas",     label: "Notas",            locked: false },
  { key: "stage",     label: "Stage",            locked: false },
  { key: "lifecycle", label: "Lifecycle",        locked: false },
  { key: "actividad", label: "Actividad",        locked: false },
  { key: "acciones",  label: "Acciones",         locked: true },
] as const;
export type ColKey = (typeof COLUMNS)[number]["key"];

export const DEFAULT_VISIBLE: Record<ColKey, boolean> = {
  nombre: true, telefono: true, email: true, rut: false,
  direccion: false, ciudad: false, region: false, notas: false,
  stage: true, lifecycle: true, actividad: true, acciones: true,
};
export const STORAGE_KEY = "agenda_col_visibility_v1";

// ── Tabs ──────────────────────────────────────────────────────────────────────

export const PAGE_SIZE = 50;

export const TABS = [
  { key: "WHATSAPP",  label: "WhatsApp",    Icon: MessageCircle },
  { key: "INSTAGRAM", label: "Instagram",   Icon: Camera },
  { key: "PAGE",      label: "Fanpage",     Icon: Globe },
  { key: "FACEBOOK",  label: "Marketplace", Icon: ShoppingBag },
] as const;
export type TabKey = (typeof TABS)[number]["key"];

export const ACTIVE_TAB_CLS = "text-foreground border-foreground";

// ── Formularios vacíos ────────────────────────────────────────────────────────

export const emptyCreateForm: CreateWhatsappContactInput = {
  phone: "", displayName: "", email: "", rut: "", city: "", notes: "",
};
export const emptyEditForm = {
  displayName: "", firstName: "", lastName: "",
  phone: "", email: "", rut: "", address: "", city: "", region: "", notes: "",
};
export type EditContactForm = typeof emptyEditForm;

// ── Clases ────────────────────────────────────────────────────────────────────

export const fieldCls = "h-10 w-full rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition";
export const tdCls    = "px-4 py-3 text-sm";
export const thCls    = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap";
