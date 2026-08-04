-- SIMPLIFICA slots:
-- - slots escalares: una fila vigente por (session_id, slot_type)
-- - telefono: multivalor por fingerprint para soportar varias líneas
--
-- La ruta /simplifica/v1/slots usa ON CONFLICT (session_id, slot_type)
-- para slots escalares; este índice parcial es el arbiter correcto.

WITH ranked_scalar_slots AS (
  SELECT
    slot_id,
    row_number() OVER (
      PARTITION BY session_id, slot_type
      ORDER BY updated_at DESC, created_at DESC, slot_id DESC
    ) AS row_number
  FROM simplifica_slots
  WHERE slot_type <> 'telefono'
)
DELETE FROM simplifica_slots slots
USING ranked_scalar_slots ranked
WHERE slots.slot_id = ranked.slot_id
  AND ranked.row_number > 1;

DROP INDEX IF EXISTS simplifica_slots_session_type_uq;

CREATE UNIQUE INDEX IF NOT EXISTS simplifica_slots_session_type_scalar_uq
  ON simplifica_slots (session_id, slot_type)
  WHERE slot_type <> 'telefono';

CREATE UNIQUE INDEX IF NOT EXISTS simplifica_slots_session_slot_fingerprint_uq
  ON simplifica_slots (session_id, slot_type, fingerprint);
