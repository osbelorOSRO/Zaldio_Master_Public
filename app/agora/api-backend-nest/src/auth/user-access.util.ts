export interface UserFeatures {
  conversations: boolean;
  reports: boolean;
  settings: boolean;
  botView: boolean;
  botControl: boolean;
  scheduleControl: boolean;
  salesManagement: boolean;
  socialPostings: boolean;
  controlEtapas: boolean;
  superadmin: boolean;
}

export interface RolConPermisos {
  nombre: string;
  rol_permiso: { permiso: { nombre: string } }[];
}

export function buildUserFeatures(
  permisos: string[],
  isSuperadmin: boolean,
): UserFeatures {
  const owned = new Set(
    permisos.map((permiso) => permiso.trim().toLowerCase()),
  );
  const canViewBot =
    owned.has('integraciones') ||
    owned.has('vista_bot') ||
    owned.has('control_bot');
  const canControlBot = owned.has('integraciones') || owned.has('control_bot');
  return {
    conversations: owned.has('operacion_comercial'),
    reports: owned.has('metricas_supervision'),
    settings: owned.has('administracion'),
    botView: canViewBot,
    botControl: canControlBot,
    scheduleControl: owned.has('operacion_comercial'),
    salesManagement: owned.has('operacion_comercial'),
    socialPostings: owned.has('integraciones'),
    controlEtapas: owned.has('configuracion_comercial'),
    superadmin: isSuperadmin,
  };
}

export function resolveRolPermisos(rol: RolConPermisos | null | undefined): {
  nombreRol: string | null;
  permisos: string[];
} {
  const permisos = rol ? rol.rol_permiso.map((rp) => rp.permiso.nombre) : [];
  const nombreRol = rol?.nombre ?? null;
  return { nombreRol, permisos };
}
