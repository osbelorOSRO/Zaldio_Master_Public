import { useNavigate } from "react-router-dom";
import { LogOut, ShieldAlert, UserCircle } from "lucide-react";
import { useSession } from "@/context/SessionContext";
import { logoutSession } from "@/services/profileService";
import { paths } from "@/routing";

/**
 * Home por defecto para usuarios sin una variante operativa de Home
 * (metricas_supervision / supervision_threads / operacion_comercial). Muestra datos
 * básicos de perfil y un aviso para solicitar permisos.
 */
export default function HomeDefault() {
  const navigate = useNavigate();
  const { user: data, clear } = useSession();

  const handleLogout = async () => {
    await logoutSession();
    clear();
    navigate(paths.login, { replace: true });
  };

  const fullName = [data?.nombre, data?.apellido].filter(Boolean).join(" ") || "—";

  return (
    <div className="mx-auto max-w-xl space-y-5">
      {/* Aviso */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <ShieldAlert size={18} />
        </span>
        <div>
          <h1 className="text-lg font-bold text-foreground">Sin permisos asignados</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Contacta al administrador para la asignación de permisos a tu usuario.
          </p>
        </div>
      </div>

      {/* Datos de perfil */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
          <UserCircle size={18} className="text-muted-foreground" />
          Mi perfil
        </div>
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Nombre</dt>
            <dd className="font-medium text-foreground">{fullName}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Usuario</dt>
            <dd className="font-medium text-foreground">{data?.username ?? "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Rol</dt>
            <dd className="font-medium text-foreground">{data?.rol ?? "—"}</dd>
          </div>
        </dl>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={handleLogout}
        className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        <LogOut size={16} />
        Cerrar sesión
      </button>
    </div>
  );
}
