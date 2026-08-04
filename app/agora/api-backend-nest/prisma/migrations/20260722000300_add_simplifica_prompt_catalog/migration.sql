-- SIMPLIFICA — catálogo de prompts versionado (TASK-055/TASK-096-follow-up,
-- sección 11.2.1). Mismo patrón DDL crudo que `simplifica_text_catalog` /
-- `simplifica_flow_catalog`: sin `model` en prisma/schema.prisma, acceso
-- vía $queryRawUnsafe. Ver simplifica/diseno_tecnico_simplifica_v3.md
-- secciones 11 y 16.7.

-- ─── simplifica_prompt_catalog ────────────────────────────────────────────
-- Una fila por (prompt_id, version): el contenido de un prompt (texto libre
-- para el Intérprete/Resolutor del motor SIMPLIFICA, sección 4) en una
-- versión del catálogo. A diferencia del flujo, el contenido es texto, no
-- un grafo — se guarda como `content text`, mismo tipo que
-- `simplifica_text_catalog.content`.
--
-- `status` reutiliza el mismo ciclo de vida único de la sección 11:
--   draft → validated → approved → published → deprecated → rolled_back
-- El runtime NO filtra por status: un hilo con checkpoint ya creado sigue
-- viendo la versión que fijó aunque esa versión pase a deprecated/
-- rolled_back (sección 11.3, retención mientras haya hilos activos).

CREATE TABLE IF NOT EXISTS simplifica_prompt_catalog (
  prompt_catalog_id  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_id          varchar(160) NOT NULL,
  version             int NOT NULL CHECK (version > 0),
  content             text NOT NULL,
  status              varchar(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN (
      'draft', 'validated', 'approved',
      'published', 'deprecated', 'rolled_back'
    )),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Identidad del catálogo: un prompt_id tiene exactamente una fila por
-- versión del catálogo.
CREATE UNIQUE INDEX IF NOT EXISTS simplifica_prompt_catalog_prompt_version_uq
  ON simplifica_prompt_catalog (prompt_id, version);

-- Lectura del runtime: traer todas las filas de una versión fijada por un
-- checkpoint (sección 11.1).
CREATE INDEX IF NOT EXISTS simplifica_prompt_catalog_version_idx
  ON simplifica_prompt_catalog (version);

-- Resolución de la última versión publicada por artefacto (sección 11.2,
-- fallback de rollback). Índice parcial: solo filas ya publicadas.
CREATE INDEX IF NOT EXISTS simplifica_prompt_catalog_published_idx
  ON simplifica_prompt_catalog (version DESC)
  WHERE status = 'published';
