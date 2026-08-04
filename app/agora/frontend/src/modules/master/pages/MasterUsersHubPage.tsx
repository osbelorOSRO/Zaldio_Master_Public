import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, Users } from "lucide-react";
import { listMasterTenants } from "../services/masterTenants.service";
import { routeTo } from "@/routing";
import { ErrorBanner } from "@/components/ErrorBanner";
import { LoadingState } from "@/components/LoadingState";

export default function MasterUsersHubPage() {
  const navigate = useNavigate();

  const { data: activeTenants = [], isLoading: loading, isError } = useQuery({
    queryKey: ["master", "tenants", "active-for-users-hub"],
    queryFn: async () => (await listMasterTenants()).filter((t) => t.status === "active"),
  });

  useEffect(() => {
    if (activeTenants.length === 1) {
      navigate(routeTo.masterTenantUsers(activeTenants[0].id), { replace: true });
    }
  }, [activeTenants, navigate]);

  const error = isError ? "No se pudo cargar la lista de tenants." : null;
  const tenants = activeTenants;
  const redirecting = activeTenants.length === 1;

  if (loading || redirecting) {
    return (
      <LoadingState className="flex h-64 items-center justify-center text-sm text-muted-foreground" />
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <ErrorBanner message={error} />
      </div>
    );
  }

  return (
    <section className="space-y-6 p-6 text-foreground">
      <div className="flex items-center gap-2">
        <Users className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-base font-semibold">Usuarios por tenant</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        Seleccioná el tenant cuyos usuarios querés gestionar.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tenants.map((t) => (
          <button
            type="button"
            key={t.id}
            onClick={() => navigate(routeTo.masterTenantUsers(t.id))}
            className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4 text-left transition-colors hover:border-primary/40 hover:bg-card/80"
          >
            <Building2 className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{t.name}</p>
              <p className="font-mono text-xs text-muted-foreground">{t.id}</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
