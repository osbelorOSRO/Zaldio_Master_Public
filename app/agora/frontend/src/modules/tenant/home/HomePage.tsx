import { hasPermission } from "@/auth/access";
import { useSession } from "@/context/SessionContext";
import HomeSuperadmin from "./variants/HomeSuperadmin";
import HomeSupervisor from "./variants/HomeSupervisor";
import HomeAgente from "./variants/HomeAgente";
import HomeDefault from "./variants/HomeDefault";

/**
 * Selector de Home tenant según el primer permiso operativo del usuario,
 * evaluado de mayor a menor jerarquía. Cada variante solo se selecciona si el
 * permiso permite consumir los endpoints que esa vista carga.
 *
 *   metricas_supervision -> Dashboard
 *   supervision_threads  -> Supervisión
 *   operacion_comercial  -> Agente
 *   (ninguno)           -> Default
 */
export default function HomePage() {
  const { user } = useSession();

  if (hasPermission(user, "metricas_supervision")) return <HomeSuperadmin />;
  if (hasPermission(user, "supervision_threads")) return <HomeSupervisor />;
  if (hasPermission(user, "operacion_comercial")) return <HomeAgente />;
  return <HomeDefault />;
}
