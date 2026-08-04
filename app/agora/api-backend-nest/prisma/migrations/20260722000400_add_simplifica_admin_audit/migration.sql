-- SIMPLIFICA — auditoría de acciones administrativas (sección 16.14,
-- TASK-057/TASK-058/TASK-059). "queda registrado como su propio evento
-- auditable" (sección 11.4) no tenía shape hasta esta migración. Mismo
-- patrón DDL crudo que el resto de las tablas SIMPLIFICA: sin `model` en
-- prisma/schema.prisma, acceso vía $queryRawUnsafe.
--
-- Se distingue del decision record (`simplifica_decisions`, sección 5.1.2):
-- ese es por-turno-de-conversación (lo genera el motor SIMPLIFICA), este es
-- por-acción-administrativa-humana (publicar/revertir un artefacto, migrar
-- un hilo puntual) — nunca lo toca el motor ni el Orquestador.

CREATE TABLE IF NOT EXISTS simplifica_admin_audit (
  audit_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_type   varchar(40) NOT NULL
    CHECK (action_type IN ('flow_migration', 'artifact_publish', 'artifact_rollback')),
  session_id    varchar(255),  -- solo aplica a flow_migration, NULL en publish/rollback (esos son globales, no por hilo)
  performed_by  varchar(120) NOT NULL,  -- usuario admin del panel
  from_version  int,
  to_version    int,
  reason        text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS simplifica_admin_audit_session_idx
  ON simplifica_admin_audit (session_id) WHERE session_id IS NOT NULL;

-- Lectura por tipo de acción (p. ej. listar publicaciones/rollbacks de un
-- artefacto) — no está en el diseño explícitamente pero es la consulta
-- obvia de un panel de auditoría; barata de mantener.
CREATE INDEX IF NOT EXISTS simplifica_admin_audit_action_type_idx
  ON simplifica_admin_audit (action_type, created_at DESC);
