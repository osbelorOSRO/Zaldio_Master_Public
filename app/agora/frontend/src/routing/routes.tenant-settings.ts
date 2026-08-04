import {
  Gauge,
  BarChart3,
  FileSpreadsheet,
  Target,
  UserSearch,
  KanbanSquare,
  Rss,
  TrendingUp,
  PackageOpen,
  ListTree,
  GitMerge,
  Radar,
  SlidersHorizontal,
  MonitorSmartphone,
  Webhook,
  Boxes,
  Bot,
  Cpu,
  Users,
  KeyRound,
  Fingerprint,
  Waypoints,
  HandCoins,
  Settings,
  UserCircle,
  Megaphone,
  PlugZap,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import type { RouteDefinition, SettingsGroupLabel } from "./types";

/**
 * Ícono del acordeón raíz de cada grupo de settings tenant. Fuente de verdad
 * para `getTenantSettingsNav` (derived.ts) — no se deriva de las rutas porque
 * un grupo no es una ruta, es un contenedor visual de varias rutas.
 */
export const SETTINGS_GROUP_ICONS: Record<SettingsGroupLabel, LucideIcon> = {
  "Sales & Marketing": Megaphone,
  Integrations: PlugZap,
  Admin: UserCog,
};

/**
 * Rutas tenant del submenú de configuración (slot "settings"), más la ruta
 * raíz de Supervision (slot "settings" sin group) y las rutas hidden que
 * dan chrome a la sección settings (`/tenant/settings`, `/tenant/profile`).
 *
 * El ORDEN es load-bearing: `getTenantSettingsNav` (derived.ts) reproduce el
 * árbol de acordeones del sidebar a partir del orden de este arreglo —
 * Sales & Marketing (Analytics -> Sales Ops -> Sales Settings) ->
 * Integrations -> Admin -> Supervision (raíz sin grupo, al final).
 * Ver SidebarCompacto.tsx.
 */
export const TENANT_SETTINGS_ROUTES: RouteDefinition[] = [
  // --- Sales & Marketing / Analytics ---
  {
    path: "/tenant/settings/dashboard",
    scope: "tenant",
    access: { feature: null, permission: "metricas_supervision", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: BarChart3, label: "Dashboard", group: "Sales & Marketing", subgroup: "Analytics" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/reports",
    scope: "tenant",
    access: { feature: "reports", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: FileSpreadsheet, label: "Reports", group: "Sales & Marketing", subgroup: "Analytics" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/ads",
    scope: "tenant",
    access: { feature: "conversations", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Target, label: "Ads Metrics", group: "Sales & Marketing", subgroup: "Analytics" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },

  // --- Sales & Marketing / Sales Ops ---
  {
    path: "/tenant/settings/leads",
    scope: "tenant",
    access: { feature: "conversations", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: UserSearch, label: "Leads", group: "Sales & Marketing", subgroup: "Sales Ops" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/pipeline",
    scope: "tenant",
    access: { feature: "conversations", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: KanbanSquare, label: "Pipeline", group: "Sales & Marketing", subgroup: "Sales Ops" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/social-postings",
    scope: "tenant",
    access: { feature: "socialPostings", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Rss, label: "Posting", group: "Sales & Marketing", subgroup: "Sales Ops" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/sales",
    scope: "tenant",
    access: { feature: null, permission: "operacion_comercial", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: TrendingUp, label: "Sales", group: "Sales & Marketing", subgroup: "Sales Ops" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },

  // --- Sales & Marketing / Sales Settings ---
  {
    path: "/tenant/settings/offers",
    scope: "tenant",
    access: { feature: null, permission: "configuracion_comercial", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: PackageOpen, label: "Offers", group: "Sales & Marketing", subgroup: "Sales Settings" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/stages",
    scope: "tenant",
    access: { feature: null, permission: "configuracion_comercial", permissionLogic: "OR", redirectTo: null },
    nav: {
      slot: "settings",
      icon: ListTree,
      label: "Conversation Status",
      group: "Sales & Marketing",
      subgroup: "Sales Settings",
    },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/transitions",
    scope: "tenant",
    access: { feature: null, permission: "configuracion_comercial", permissionLogic: "OR", redirectTo: null },
    nav: {
      slot: "settings",
      icon: GitMerge,
      label: "Transitions",
      group: "Sales & Marketing",
      subgroup: "Sales Settings",
    },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/signals",
    scope: "tenant",
    access: { feature: null, permission: "configuracion_comercial", permissionLogic: "OR", redirectTo: null },
    nav: {
      slot: "settings",
      icon: Radar,
      label: "Lead Scoring",
      group: "Sales & Marketing",
      subgroup: "Sales Settings",
    },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/lead-catalog",
    scope: "tenant",
    access: { feature: null, permission: "configuracion_comercial", permissionLogic: "OR", redirectTo: null },
    nav: {
      slot: "settings",
      icon: SlidersHorizontal,
      label: "Lifecycle Thresholds",
      group: "Sales & Marketing",
      subgroup: "Sales Settings",
    },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },

  // --- Integrations ---
  {
    path: "/tenant/settings/bot",
    scope: "tenant",
    access: { feature: "botView", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: MonitorSmartphone, label: "WhatsApp Web - Baileys", group: "Integrations" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/integrations",
    scope: "tenant",
    access: { feature: null, permission: "integraciones", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Webhook, label: "Webhooks & APIs", group: "Integrations" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/integrations/facebook",
    scope: "tenant",
    access: { feature: null, permission: "integraciones", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Boxes, label: "Meta Suite", group: "Integrations" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/integrations/bot-config",
    scope: "tenant",
    access: { feature: null, permission: "integraciones", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Bot, label: "Automation Settings", group: "Integrations" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/integrations/simplifica-control",
    scope: "tenant",
    access: { feature: null, permission: "integraciones", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Cpu, label: "SIMPLIFICA Control", group: "Integrations" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },

  // --- Admin ---
  {
    path: "/tenant/settings/users",
    scope: "tenant",
    access: { feature: null, permission: "administracion", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Users, label: "Users", group: "Admin" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/roles",
    scope: "tenant",
    access: { feature: null, permission: "administracion", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: KeyRound, label: "Roles", group: "Admin" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/sessions",
    scope: "tenant",
    access: { feature: null, permission: "administracion", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Fingerprint, label: "Sessions", group: "Admin" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/assignment",
    scope: "tenant",
    access: {
      feature: null,
      permission: "configuracion_comercial",
      permissionLogic: "OR",
      redirectTo: null,
    },
    nav: { slot: "settings", icon: Waypoints, label: "Assignments", group: "Admin" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/remunerations",
    scope: "tenant",
    access: { feature: null, permission: "administracion", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: HandCoins, label: "Payroll", group: "Admin" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/remunerations/employees",
    scope: "tenant",
    access: { feature: null, permission: "administracion", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "hidden", icon: null, label: null },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/settings/remunerations/config",
    scope: "tenant",
    access: { feature: null, permission: "administracion", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "hidden", icon: null, label: null },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },

  // --- Root (sin grupo) ---
  {
    // immersive porque BaseLayout usa pathname.startsWith("/meta-inbox")
    path: "/tenant/settings/supervision",
    scope: "tenant",
    access: { feature: null, permission: "metricas_supervision", permissionLogic: "OR", redirectTo: null },
    nav: { slot: "settings", icon: Gauge, label: "Supervision" },
    layout: { immersive: true },
    legacy: false,
    redirectTarget: null,
  },

  // --- Chrome hidden de la sección settings ---
  {
    // página Settings base, sin item propio en el sidebar principal/settings (slot hidden
    // la excluye de los getters main/settings); suministra icon+label para que el BottomNav
    // tenant pueda renderizar su enlace "Settings".
    path: "/tenant/settings",
    scope: "tenant",
    access: {
      feature: null,
      permission: ["administracion", "configuracion_comercial", "metricas_supervision", "integraciones"],
      permissionLogic: "OR",
      redirectTo: null,
    },
    nav: { slot: "hidden", icon: Settings, label: "Settings" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    // Profile es chrome standalone del sidebar, no parte de mainItems/settingsSubItems;
    // se conserva icon+label para empatar el enlace Profile del sidebar, pero slot hidden
    // para excluirlo de los getters main/settings.
    path: "/tenant/profile",
    scope: "tenant",
    access: { feature: null, permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "hidden", icon: UserCircle, label: "Profile" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
];
