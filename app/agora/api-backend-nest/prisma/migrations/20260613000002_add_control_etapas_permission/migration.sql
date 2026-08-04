-- Permiso para el panel de gestión de etapas conversacionales (StageControl).
-- Idempotente: la tabla permiso no tiene unique sobre nombre.
INSERT INTO "permiso" ("nombre")
SELECT 'control_etapas'
WHERE NOT EXISTS (
  SELECT 1 FROM "permiso" WHERE "nombre" = 'control_etapas'
);
