-- Add 'telefono' to the simplifica_slots slot_type CHECK constraint.
ALTER TABLE simplifica_slots DROP CONSTRAINT IF EXISTS simplifica_slots_slot_type_check;
ALTER TABLE simplifica_slots ADD CONSTRAINT simplifica_slots_slot_type_check
  CHECK (slot_type IN ('rut','lineas','cantidad_lineas','tramite','oferta_seleccionada','telefono'));
