import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Building2, DatabaseZap, RefreshCw, Wrench } from "lucide-react";
import apiClient from "@/lib/apiClient";
import { listMasterTenants, type MasterTenant } from "../services/masterTenants.service";
import { paths } from "@/routing";

type HealthState = {
  api: boolean | null;
  db: boolean | null;
};

const healthChipClass = (value: boolean | null) => {
  if (value === true) return "border-border bg-muted text-foreground";
  if (value === false) return "border-border bg-muted text-foreground";
  return "border-border bg-input text-muted-foreground";
};

const normalizeTenants = (payload: unknown): MasterTenant[] => {
  if (Array.isArray(payload)) return payload as MasterTenant[];
  if (payload && typeof payload === "object") {
    const maybeItems = (payload as { items?: unknown }).items;
    if (Array.isArray(maybeItems)) return maybeItems as MasterTenant[];
    const maybeData = (payload as { data?: unknown }).data;
    if (Array.isArray(maybeData)) return maybeData as MasterTenant[];
  }
  return [];
};

type MasterHomeData = { tenants: MasterTenant[]; health: HealthState; error: string | null };

const EMPTY_TENANTS: MasterTenant[] = [];

const loadMasterHome = async (): Promise<MasterHomeData> => {
  const [tenantList, apiPing, dbPing] = await Promise.allSettled([
    listMasterTenants(),
    apiClient.get("/ping"),
    apiClient.get("/ping/db"),
  ]);

  const tenants = tenantList.status === "fulfilled" ? normalizeTenants(tenantList.value) : [];
  const error = tenantList.status === "fulfilled"
    ? null
    : (tenantList.reason as Error)?.message || "No se pudieron cargar los tenants";

  return {
    tenants,
    health: { api: apiPing.status === "fulfilled", db: dbPing.status === "fulfilled" },
    error,
  };
};

export default function MasterHomePage() {
  const { data, isLoading: loading, refetch } = useQuery({
    queryKey: ["master", "home"],
    queryFn: loadMasterHome,
  });

  const tenants = data?.tenants ?? EMPTY_TENANTS;
  const health = data?.health ?? { api: null, db: null };
  const error = data?.error ?? null;

  const totals = useMemo(
    () => ({
      total: tenants.length,
      active: tenants.filter((item) => item.status === "active").length,
      suspended: tenants.filter((item) => item.status === "suspended").length,
      archived: tenants.filter((item) => item.status === "archived").length,
    }),
    [tenants],
  );

  const recentTenants = tenants.slice(0, 5);

  return (
    <section className="space-y-6 text-foreground">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Master</p>
          <h1 className="text-3xl font-bold text-foreground">Home</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Control central de tenants, runtime y estado operativo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-4 py-2 text-sm font-medium text-foreground transition hover:bg-card"
        >
          <RefreshCw size={16} />
          Refrescar
        </button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-border bg-muted p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Tenants</p>
          <p className="mt-2 text-3xl font-black">{loading ? "…" : totals.total}</p>
          <p className="mt-2 text-sm text-muted-foreground">Total registrados en el backend master.</p>
        </article>
        <article className="rounded-2xl border border-border bg-muted p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Activos</p>
          <p className="mt-2 text-3xl font-black">{loading ? "…" : totals.active}</p>
          <p className="mt-2 text-sm text-muted-foreground">Operativos y disponibles.</p>
        </article>
        <article className="rounded-2xl border border-border bg-muted p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Suspendidos</p>
          <p className="mt-2 text-3xl font-black">{loading ? "…" : totals.suspended}</p>
          <p className="mt-2 text-sm text-muted-foreground">En pausa por decisión operativa.</p>
        </article>
        <article className="rounded-2xl border border-border bg-muted p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Archivados</p>
          <p className="mt-2 text-3xl font-black">{loading ? "…" : totals.archived}</p>
          <p className="mt-2 text-sm text-muted-foreground">Fuera de operación activa.</p>
        </article>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-border bg-muted p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Acceso rápido</h2>
              <p className="text-sm text-muted-foreground">Entra directo a la administración de tenants.</p>
            </div>
            <Link
              to={paths.masterTenants}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition hover:bg-card"
            >
              <Building2 size={16} />
              Tenants
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">API master</p>
              <div className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${healthChipClass(health.api)}`}>
                <Activity size={14} className="mr-2" />
                {health.api === null ? "Desconocido" : health.api ? "OK" : "Fallando"}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">DB master</p>
              <div className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${healthChipClass(health.db)}`}>
                <DatabaseZap size={14} className="mr-2" />
                {health.db === null ? "Desconocida" : health.db ? "OK" : "Fallando"}
              </div>
            </div>
            <Link
              to={paths.masterWaControl}
              className="rounded-xl border border-border bg-background p-4 transition hover:bg-card md:col-span-2"
            >
              <div className="flex items-center gap-2">
                <Wrench size={16} className="text-muted-foreground" />
                <p className="text-sm font-medium">WA operativo</p>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Abre el panel operativo del bot WA desde master.
              </p>
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-muted p-5">
          <h2 className="text-xl font-semibold">Tenants recientes</h2>
          <p className="text-sm text-muted-foreground">Vista rápida de los primeros registros cargados.</p>
          <div className="mt-4 space-y-3">
            {recentTenants.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay tenants registrados.</p>
            ) : (
              recentTenants.map((tenant) => (
                <Link
                  key={tenant.id}
                  to={paths.masterTenants}
                  className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3 transition hover:bg-card"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{tenant.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{tenant.subdomain}</p>
                  </div>
                  <span className="rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold uppercase text-muted-foreground">
                    {tenant.status}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
