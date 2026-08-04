-- Asigna el permiso control_etapas a agente, supervisor y superadmin.
-- Idempotente: ON CONFLICT DO NOTHING.
INSERT INTO "rol_permiso" ("rol_id", "permiso_id")
SELECT r.id, p.id
FROM "rol" r, "permiso" p
WHERE r.nombre IN ('agente', 'supervisor', 'superadmin')
  AND p.nombre = 'control_etapas'
ON CONFLICT DO NOTHING;
