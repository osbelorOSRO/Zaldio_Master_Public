export const SUPERADMIN_USERNAME = 'zld_obel';

export const AUTH_PERMISSIONS = [
  'operacion_comercial',
  'supervision_threads',
  'configuracion_comercial',
  'metricas_supervision',
  'integraciones',
  'administracion',
] as const;

export const AUTH_LEGACY_PERMISSIONS = [
  'gestion_ventas',
  'ver_reportes',
  'editar_configuracion',
  'gestion_integraciones',
  'gestion_conexiones',
  'gestionar_usuarios',
  'vista_bot',
  'control_bot',
  'control_agenda',
  'control_agentes',
  'control_etapas',
  'control_estadistico',
] as const;

export const AUTH_MANAGED_PERMISSION_NAMES = [
  ...AUTH_PERMISSIONS,
  ...AUTH_LEGACY_PERMISSIONS,
] as const;

export const AUTH_ROLE_PERMISSION_MATRIX = [
  {
    name: 'agente',
    permissions: ['operacion_comercial'] as const,
  },
  {
    name: 'supervisor',
    permissions: [
      'operacion_comercial',
      'supervision_threads',
      'configuracion_comercial',
      'metricas_supervision',
      'integraciones',
    ] as const,
  },
  {
    name: 'superadmin',
    permissions: AUTH_PERMISSIONS,
  },
] as const;
