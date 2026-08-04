-- SIMPLIFICA — catálogo de flujos versionado (TASK-055/TASK-096-follow-up,
-- sección 11.2.1). Mismo patrón DDL crudo que `simplifica_text_catalog`
-- (migración 20260719000800): sin `model` en prisma/schema.prisma, acceso
-- vía $queryRawUnsafe. Ver simplifica/diseno_tecnico_simplifica_v3.md
-- secciones 11 y 16.7.

-- ─── simplifica_flow_catalog ──────────────────────────────────────────────
-- Una fila por (flow_id, version): la definición de un flujo (grafo de
-- nodos) en una versión del catálogo. `definition` se guarda como jsonb de
-- forma opaca — el shape real del grafo (nodos/transiciones) lo define la
-- primera carga de datos real (fuera de alcance de esta migración, ver
-- TASK-055 notes), pero el acceso de la migración manual de hilo (sección
-- 11.4/16.13) asume que las claves de primer nivel del objeto son los
-- `nodeId` del flujo — es el único contrato que esta tabla necesita
-- imponer hoy.
--
-- `status` reutiliza el ciclo de vida único ya definido para los artefactos
-- administrados (flujo/texto/prompt) en la sección 11:
--   draft → validated → approved → published → deprecated → rolled_back
-- El runtime NO filtra por status: un hilo con checkpoint ya creado debe
-- seguir viendo la versión que fijó aunque esa versión pase a
-- deprecated/rolled_back (sección 11.3, retención mientras haya hilos
-- activos).

CREATE TABLE IF NOT EXISTS simplifica_flow_catalog (
  flow_catalog_id  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id          varchar(160) NOT NULL,
  version          int NOT NULL CHECK (version > 0),
  definition       jsonb NOT NULL,
  status           varchar(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN (
      'draft', 'validated', 'approved',
      'published', 'deprecated', 'rolled_back'
    )),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Identidad del catálogo (mismo criterio que simplifica_text_catalog): un
-- flow_id tiene exactamente una fila por versión del catálogo.
CREATE UNIQUE INDEX IF NOT EXISTS simplifica_flow_catalog_flow_version_uq
  ON simplifica_flow_catalog (flow_id, version);

-- Lectura del runtime / migración manual: traer todas las filas de una
-- versión fijada por un checkpoint (sección 11.1), o la fila puntual
-- (flow_id, version) que consulta la migración manual (sección 11.4).
CREATE INDEX IF NOT EXISTS simplifica_flow_catalog_version_idx
  ON simplifica_flow_catalog (version);

-- Resolución de la última versión publicada por artefacto (sección 11.2,
-- fallback de rollback). Índice parcial: solo filas ya publicadas.
CREATE INDEX IF NOT EXISTS simplifica_flow_catalog_published_idx
  ON simplifica_flow_catalog (version DESC)
  WHERE status = 'published';
