import SupervisionPage from "@/modules/tenant/settings/supervision/SupervisionPage";

/**
 * Home para usuarios con permiso `supervision_threads` (supervisor).
 * Reutiliza la vista de supervisión existente sin reconstruir su lógica.
 */
export default function HomeSupervisor() {
  return <SupervisionPage />;
}
