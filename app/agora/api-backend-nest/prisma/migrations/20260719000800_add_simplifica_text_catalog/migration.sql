-- SIMPLIFICA — catálogo de textos versionado (TASK-096, movido antes del
-- Sprint 5). Mismo patrón DDL crudo que el resto de las tablas SIMPLIFICA
-- (simplifica_checkpoints / simplifica_evaluation_callbacks): sin `model` en
-- prisma/schema.prisma, acceso vía $queryRawUnsafe. Ver
-- simplifica/diseno_tecnico_simplifica_v3.md secciones 11 y 16.7.
--
-- Motivo del adelanto (sección 16.7, corrección 2026-07-19): el walking
-- skeleton (Sprint 5) y los temas recurrentes (Sprint 8) necesitan
-- promptTextId reales para escribir el primer guión con texto real, no un
-- placeholder inline. Por eso esta tabla existe antes de la Etapa 11.

-- ─── simplifica_text_catalog ──────────────────────────────────────────────
-- Una fila por (text_id, version): el contenido de un texto en una versión
-- del catálogo. `channel` es opcional (NULL = texto común a todos los
-- canales; con valor = variante específica de canal). El endpoint
-- GET /simplifica/v1/config/runtime devuelve las filas de una versión dada
-- (la que el checkpoint del hilo fijó al bootstrap, sección 11.1).
--
-- `status` reutiliza el ciclo de vida único ya definido para los artefactos
-- administrados (flujo/texto/prompt) en la sección 11:
--   draft → validated → approved → published → deprecated → rolled_back
-- No se inventa un ciclo nuevo para este artefacto. La API de publicación /
-- rollback / transición de estado es trabajo de la Etapa 11 (Sprint 9); esta
-- migración solo crea la tabla y su vocabulario de estados. El runtime NO
-- filtra por status: un hilo con checkpoint ya creado debe seguir viendo las
-- filas de la versión que fijó aunque esa versión pase a deprecated/
-- rolled_back (sección 11.3, retención mientras haya hilos activos).

CREATE TABLE IF NOT EXISTS simplifica_text_catalog (
  text_catalog_id  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text_id          varchar(160) NOT NULL,
  version          int NOT NULL CHECK (version > 0),
  content          text NOT NULL,
  channel          varchar(40),
  status           varchar(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN (
      'draft', 'validated', 'approved',
      'published', 'deprecated', 'rolled_back'
    )),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Identidad del catálogo (sección 16.7): un text_id tiene exactamente una
-- fila por versión. `channel` es un atributo de esa fila, no parte de la
-- clave — no coexisten variante de canal y variante común para el mismo
-- (text_id, version).
CREATE UNIQUE INDEX IF NOT EXISTS simplifica_text_catalog_text_version_uq
  ON simplifica_text_catalog (text_id, version);

-- Lectura del runtime: traer todas las filas de una versión fijada por un
-- checkpoint (sección 11.1).
CREATE INDEX IF NOT EXISTS simplifica_text_catalog_version_idx
  ON simplifica_text_catalog (version);

-- Resolución de la última versión publicada (para futuros bootstraps, cuando
-- exista la API de publicación de la Etapa 11). Índice parcial: solo filas
-- ya publicadas.
CREATE INDEX IF NOT EXISTS simplifica_text_catalog_published_idx
  ON simplifica_text_catalog (version DESC)
  WHERE status = 'published';
