import React, { lazy } from "react";

import Login from "@/modules/tenant/public/Login";
import EscaneoQR from "@/modules/tenant/public/EscaneoQR";
import ResetPassword from "@/modules/tenant/public/ResetPassword";
import Setup2FA from "@/modules/tenant/public/Setup2FA";

const HomePage = lazy(() => import("@/modules/tenant/home/HomePage"));
const Agenda = lazy(() => import("@/modules/tenant/contacts/Agenda"));
const Usuarios = lazy(() => import("@/modules/tenant/settings/access/Usuarios"));
const Roles = lazy(() => import("@/modules/tenant/settings/access/Roles"));
const MetaInboxPage = lazy(() => import("@/modules/tenant/threads/MetaInboxPage"));
const WhatsappAdsPage = lazy(() => import("@/modules/tenant/settings/ads/WhatsappAdsPage"));
const Ajustes = lazy(() => import("@/modules/tenant/settings/Ajustes"));
const Sesiones = lazy(() => import("@/modules/tenant/settings/access/Sesiones"));
const Reportes = lazy(() => import("@/modules/tenant/settings/reports/Reportes"));
const WaControlPage = lazy(() => import("@/modules/wa/pages/WaControlPage"));
const MasterTenantsPage = lazy(() => import("@/modules/master/pages/MasterTenantsPage"));
const TransitionRules = lazy(() => import("@/modules/tenant/settings/transitions/TransitionRules"));
const SignalScoringRules = lazy(() => import("@/modules/tenant/settings/signals/SignalScoringRules"));
const ThreadAssignmentSettingsPage = lazy(
  () => import("@/modules/tenant/settings/assignment/ThreadAssignmentSettingsPage"),
);
const SupervisionPage = lazy(() => import("@/modules/tenant/settings/supervision/SupervisionPage"));
const DashboardPage = lazy(() =>
  import("@/modules/dashboard/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const StageTemplatesPage = lazy(() => import("@/modules/tenant/settings/stages/StageTemplatesPage"));
const OffersPage = lazy(() => import("@/modules/tenant/settings/offers/OffersPage"));
const MetaConfigPage = lazy(() => import("@/modules/tenant/settings/integrations/MetaConfigPage"));
const FcaConfigPage = lazy(() => import("@/modules/tenant/settings/integrations/FcaConfigPage"));
const BotConfigPage = lazy(() => import("@/modules/tenant/settings/integrations/BotConfigPage"));
const SimplificaControlPage = lazy(() => import("@/modules/tenant/settings/integrations/SimplificaControlPage"));
const ProfilePage = lazy(() => import("@/modules/profile/ProfilePage"));
const VentasPage = lazy(() => import("@/modules/tenant/settings/ventas/VentasPage"));
const RemuneracionesPage = lazy(() => import("@/modules/tenant/settings/remunerations/RemuneracionesPage"));
const EmpleadosPage = lazy(() => import("@/modules/tenant/settings/remunerations/EmpleadosPage"));
const ConfiguracionRemuneracionesPage = lazy(() => import("@/modules/tenant/settings/remunerations/ConfiguracionRemuneracionesPage"));
const LeadsPage = lazy(() => import("@/modules/tenant/settings/leads/LeadsPage"));
const PipelinePage = lazy(() => import("@/modules/tenant/settings/leads/PipelinePage"));
const SocialPostingsPage = lazy(() => import("@/modules/tenant/settings/social-postings/SocialPostingsPage"));
const LeadCatalogPage = lazy(() => import("@/modules/tenant/settings/leads/LeadCatalogPage"));
const MasterHomePage = lazy(() => import("@/modules/master/pages/MasterHomePage"));
const MasterTenantUsersPage = lazy(() => import("@/modules/master/pages/MasterTenantUsersPage"));
const MasterUsersHubPage = lazy(() => import("@/modules/master/pages/MasterUsersHubPage"));
const MasterPlatformUsersPage = lazy(() => import("@/modules/master/pages/MasterPlatformUsersPage"));
const MasterAjustesPage = lazy(() => import("@/modules/master/pages/MasterAjustesPage"));

type RouteComponent =
  | React.LazyExoticComponent<React.ComponentType>
  | React.ComponentType;

/**
 * Única tabla que acopla una ruta activa con su componente React.
 * El registro (`registry.ts`) permanece como metadata pura.
 */
export const routeComponents: Record<string, RouteComponent> = {
  "/login": Login,
  "/escaneo-qr": EscaneoQR,
  "/reset-password": ResetPassword,
  "/setup-2fa": Setup2FA,
  "/tenant/home": HomePage,
  "/tenant/contacts": Agenda,
  "/tenant/threads": MetaInboxPage,
  "/tenant/settings/leads": LeadsPage,
  "/tenant/settings/pipeline": PipelinePage,
  "/tenant/settings/supervision": SupervisionPage,
  "/tenant/settings/dashboard": DashboardPage,
  "/tenant/settings/reports": Reportes,
  "/tenant/settings/ads": WhatsappAdsPage,
  "/tenant/settings/social-postings": SocialPostingsPage,
  "/tenant/settings/users": Usuarios,
  "/tenant/settings/roles": Roles,
  "/tenant/settings/sessions": Sesiones,
  "/tenant/settings/sales": VentasPage,
  "/tenant/settings/remunerations": RemuneracionesPage,
  "/tenant/settings/remunerations/employees": EmpleadosPage,
  "/tenant/settings/remunerations/config": ConfiguracionRemuneracionesPage,
  "/tenant/settings/lead-catalog": LeadCatalogPage,
  "/tenant/settings/transitions": TransitionRules,
  "/tenant/settings/signals": SignalScoringRules,
  "/tenant/settings/assignment": ThreadAssignmentSettingsPage,
  "/tenant/settings/bot": WaControlPage,
  "/tenant/settings/stages": StageTemplatesPage,
  "/tenant/settings/offers": OffersPage,
  "/tenant/settings/integrations": MetaConfigPage,
  "/tenant/settings/integrations/facebook": FcaConfigPage,
  "/tenant/settings/integrations/bot-config": BotConfigPage,
  "/tenant/settings/integrations/simplifica-control": SimplificaControlPage,
  "/tenant/settings": Ajustes,
  "/tenant/profile": ProfilePage,
  "/master/home": MasterHomePage,
  "/master/settings": MasterAjustesPage,
  "/master/settings/tenants": MasterTenantsPage,
  "/master/settings/users": MasterUsersHubPage,
  "/master/settings/master-users": MasterPlatformUsersPage,
  "/master/settings/bot": WaControlPage,
  "/master/profile": ProfilePage,
  "/master/settings/tenants/:id/usuarios": MasterTenantUsersPage,
};
