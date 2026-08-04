-- Permiso para la vista de supervision de cola humana (control de agentes).
-- Idempotente: la tabla permiso no tiene unique sobre nombre.
INSERT INTO "permiso" ("nombre")
SELECT 'control_agentes'
WHERE NOT EXISTS (
  SELECT 1 FROM "permiso" WHERE "nombre" = 'control_agentes'
);
