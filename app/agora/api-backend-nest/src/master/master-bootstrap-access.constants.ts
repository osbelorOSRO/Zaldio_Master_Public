export const SUPERADMIN_USERNAME = 'zld_obel';

/**
 * Catálogo de permisos de master. Mismo vocabulario que el catálogo de
 * tenant (AUTH_PERMISSIONS), pero solo el subconjunto que aplica al panel
 * de master: no hay ventas, agenda ni gestión de conexiones/integraciones
 * en este contexto — solo configuración, usuarios, y control/vista del bot
 * (WaControlPage se reutiliza en master para controlar el bot de un tenant).
 */
export const MASTER_PERMISSIONS = [
  'editar_configuracion',
  'gestionar_usuarios',
  'control_bot',
  'vista_bot',
] as const;

/**
 * Solo dos roles en master: superadmin y operador — no supervisor/agente
 * (eso es de tenant). Por ahora ambos con los mismos permisos (todos) a
 * propósito, para no enredarse con granularidad fina todavía — diferenciar
 * qué puede hacer cada uno queda para después.
 */
export const MASTER_ROLE_PERMISSION_MATRIX = [
  {
    name: 'operador',
    permissions: MASTER_PERMISSIONS,
  },
  {
    name: 'superadmin',
    permissions: MASTER_PERMISSIONS,
  },
] as const;
