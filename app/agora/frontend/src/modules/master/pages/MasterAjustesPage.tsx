import { Link } from "react-router-dom";
import { Building2, ShieldCheck, Users, Wrench } from "lucide-react";
import { paths } from "@/routing";

const settingsCards = [
  {
    to: paths.masterTenants,
    title: "Tenants",
    description: "Catálogo maestro, estado operativo y runtime público de tenants.",
    Icon: Building2,
  },
  {
    to: paths.masterUsers,
    title: "Usuarios",
    description: "Gestión de usuarios de cada tenant (prerregistro, reset de contraseña y 2FA).",
    Icon: Users,
  },
  {
    to: paths.masterPlatformUsers,
    title: "Superadmins",
    description: "Usuarios propios de la plataforma master (no de un tenant): rol y accesos.",
    Icon: ShieldCheck,
  },
  {
    to: paths.masterWaControl,
    title: "Bot",
    description: "Control del bot de WhatsApp y estado de sesiones.",
    Icon: Wrench,
  },
];

export default function MasterAjustesPage() {
  return (
    <section className="space-y-8 text-foreground">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Ajustes</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Administración de tenants, usuarios y herramientas operativas de master.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {settingsCards.map(({ to, title, description, Icon }) => (
          <Link
            key={to}
            to={to}
            className="rounded-2xl border border-border bg-muted p-6 transition hover:bg-card"
          >
            <Icon className="mb-4 h-8 w-8 text-foreground" />
            <h2 className="text-xl font-semibold text-foreground">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{description}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
