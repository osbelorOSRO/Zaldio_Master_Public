import { DashboardPage } from "@/modules/dashboard/DashboardPage";

/**
 * Home para usuarios con permiso `metricas_supervision`.
 * Reutiliza el dashboard de estadísticas existente, cuyo backend exige ese permiso.
 */
export default function HomeSuperadmin() {
  return <DashboardPage />;
}
