import { Link } from "react-router-dom";
import { KeyRound, Users, Activity, Wrench, LayoutList, PackageOpen, Plug, GitMerge, Zap, TrendingUp, Globe, ListChecks, FileSpreadsheet, Megaphone, Building2, Shuffle, HandCoins } from "lucide-react";
import { hasFeature, hasPermission } from "@/auth/access";
import { useSession } from "@/context/SessionContext";
import { env } from "@/lib/env";
import { paths } from "@/routing";

const adminCards = [
  {
    to: paths.settingsUsers,
    title: "Usuarios",
    description: "Prerregistro, edición de datos base y asignación de rol.",
    Icon: Users,
    permission: "administracion",
  },
  {
    to: paths.settingsRoles,
    title: "Roles y permisos",
    description: "Configuración de permisos por rol según la nueva matriz de acceso.",
    Icon: KeyRound,
    permission: "administracion",
  },
  {
    to: paths.settingsSessions,
    title: "Sesiones activas",
    description: "Control en vivo de sesiones abiertas. Permite cerrar sesiones individualmente.",
    Icon: Activity,
    permission: "administracion",
  },
  {
    to: paths.settingsSales,
    title: "Registro de ventas",
    description: "Ingreso manual de ventas, catálogo de ofertas y matriz de precios por rango.",
    Icon: TrendingUp,
    permission: "operacion_comercial",
  },
  {
    to: paths.settingsRemunerations,
    title: "Remuneraciones",
    description: "Perfiles laborales, modalidad, sueldo base y datos previsionales.",
    Icon: HandCoins,
    permission: "administracion",
  },
  {
    to: paths.settingsLeadCatalog,
    title: "Listas de análisis",
    description: "Edita los motivos de pérdida, tipos de cliente, modalidades y tags de verbalización del formulario de ventas.",
    Icon: ListChecks,
    permission: "configuracion_comercial",
  },
];

const scoringCards = [
  {
    to: paths.settingsTransition,
    title: "Reglas de transición",
    description: "Umbrales de score que determinan el estado del actor (QUALIFIED, CHURNED, etc.).",
    Icon: GitMerge,
    permission: "configuracion_comercial",
  },
  {
    to: paths.settingsSignals,
    title: "Señales de puntuación",
    description: "Deltas de score por tipo de señal detectada en conversaciones.",
    Icon: Zap,
    permission: "configuracion_comercial",
  },
  {
    to: paths.settingsAssignment,
    title: "Asignación humana",
    description: "Política del tenant para claim, round robin y alcance por número.",
    Icon: Shuffle,
    permission: "configuracion_comercial",
  },
];

const toolCards = [
  {
    to: paths.waControl,
    title: "Bot",
    description: "Control del bot de WhatsApp y reglas de automatización.",
    Icon: Wrench,
    permission: "integraciones",
  },
  {
    to: paths.masterTenants,
    title: "Tenants",
    description: "Catálogo maestro, estado operativo y runtime público de tenants.",
    Icon: Building2,
    feature: "superadmin" as const,
    scope: "master" as const,
  },
  {
    to: paths.stages,
    title: "Stages",
    description: "Plantillas de etapas del ciclo de vida de conversaciones.",
    Icon: LayoutList,
    permission: "configuracion_comercial",
  },
  {
    to: paths.offers,
    title: "Offers",
    description: "Gestión de ofertas y planes comerciales.",
    Icon: PackageOpen,
    permission: "configuracion_comercial",
  },
  {
    to: paths.integrations,
    title: "Integrations",
    description: "Conexiones externas y configuración de canales.",
    Icon: Plug,
    permission: "integraciones",
  },
  {
    to: paths.fcaIntegrations,
    title: "Facebook / Marketplace",
    description: "Integración de perfil personal de Facebook vía fca-unofficial.",
    Icon: Globe,
    permission: "integraciones",
  },
];

export default function Ajustes() {
  const { user } = useSession();

  const visibleTools = toolCards.filter(
    ({ feature, permission, scope }) =>
      hasFeature(user, feature) &&
      hasPermission(user, permission) &&
      (!scope || env.appScope === scope),
  );
  const visibleAdminCards = adminCards.filter(({ permission }) => hasPermission(user, permission));
  const visibleScoringCards = scoringCards.filter(({ permission }) => hasPermission(user, permission));

  const moduleCards = [
    hasPermission(user, "metricas_supervision") && { to: paths.reports, title: "Reportes", description: "Exportación CSV de actividad conversacional.", Icon: FileSpreadsheet },
    hasPermission(user, "operacion_comercial") && { to: paths.metaAds, title: "Ads WA", description: "Leads y estadísticas de campañas de WhatsApp Ads.", Icon: Megaphone },
  ].filter(Boolean) as Array<{ to: string; title: string; description: string; Icon: React.ComponentType<{ className?: string }> }>;

  return (
    <section className="space-y-8 text-foreground">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Ajustes</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Administración de accesos, herramientas operativas e integraciones.
        </p>
      </div>

      <div className="space-y-6">
        {moduleCards.length > 0 && (
          <>
            <p className="text-sm font-medium text-muted-foreground">Módulos</p>
            <div className="grid gap-4 md:grid-cols-2">
              {moduleCards.map(({ to, title, description, Icon }) => (
                <Link key={to} to={to} className="rounded-2xl border border-border bg-muted p-6 transition hover:bg-card">
                  <Icon className="mb-4 h-8 w-8 text-foreground" />
                  <h2 className="text-xl font-semibold text-foreground">{title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{description}</p>
                </Link>
              ))}
            </div>
          </>
        )}

        {visibleAdminCards.length > 0 && (
          <>
            <p className="text-sm font-medium text-muted-foreground">Administración</p>
            <div className="grid gap-4 md:grid-cols-2">
              {visibleAdminCards.map(({ to, title, description, Icon }) => (
                <Link key={to} to={to} className="rounded-2xl border border-border bg-muted p-6 transition hover:bg-card">
                  <Icon className="mb-4 h-8 w-8 text-foreground" />
                  <h2 className="text-xl font-semibold text-foreground">{title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{description}</p>
                </Link>
              ))}
            </div>
          </>
        )}

        {visibleScoringCards.length > 0 && (
          <>
            <p className="text-sm font-medium text-muted-foreground">Scoring & Ciclo de vida</p>
            <div className="grid gap-4 md:grid-cols-2">
              {visibleScoringCards.map(({ to, title, description, Icon }) => (
                <Link key={to} to={to} className="rounded-2xl border border-border bg-muted p-6 transition hover:bg-card">
                  <Icon className="mb-4 h-8 w-8 text-foreground" />
                  <h2 className="text-xl font-semibold text-foreground">{title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{description}</p>
                </Link>
              ))}
            </div>
          </>
        )}

        {visibleTools.length > 0 && (
          <>
            <p className="text-sm font-medium text-muted-foreground">Herramientas</p>
            <div className="grid gap-4 md:grid-cols-2">
              {visibleTools.map(({ to, title, description, Icon }) => (
                <Link key={to} to={to} className="rounded-2xl border border-border bg-muted p-6 transition hover:bg-card">
                  <Icon className="mb-4 h-8 w-8 text-foreground" />
                  <h2 className="text-xl font-semibold text-foreground">{title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{description}</p>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
