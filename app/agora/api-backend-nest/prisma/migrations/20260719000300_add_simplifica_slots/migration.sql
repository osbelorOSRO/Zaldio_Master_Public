-- SIMPLIFICA — persistencia de slots (sección 16.3 del diseño técnico,
-- TASK-007). Mismo patrón que simplifica_checkpoints: DDL crudo, sin
-- `model` en prisma/schema.prisma, acceso vía $queryRawUnsafe.
--
-- Una fila por (session_id, slot_type): valor vigente del slot, no
-- historial. CAP no es un slot de SIMPLIFICA — no se modela acá.

CREATE TABLE IF NOT EXISTS simplifica_slots (
  slot_id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        varchar(255) NOT NULL,
  slot_type         varchar(40) NOT NULL
    CHECK (slot_type IN (
      'rut', 'lineas', 'cantidad_lineas', 'tramite', 'oferta_seleccionada'
    )),
  raw_value         text NOT NULL,
  normalized_value  jsonb NOT NULL,
  fingerprint       varchar(64) NOT NULL,
  correction_count  int NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS simplifica_slots_session_type_uq
  ON simplifica_slots (session_id, slot_type);
