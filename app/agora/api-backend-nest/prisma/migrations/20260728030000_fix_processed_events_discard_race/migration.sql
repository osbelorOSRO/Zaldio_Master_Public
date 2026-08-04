-- Corrige una condición de carrera confirmada en vivo el 2026-07-28: un
-- resultado tardío descartado (outcome='discarded') y una entrega
-- genuinamente exitosa (outcome='applied') para el MISMO commercialCheckId
-- compartían el mismo event_id como PRIMARY KEY. Cualquiera que insertara
-- primero "ganaba" el slot vía `ON CONFLICT (event_id) DO NOTHING` — un
-- descarte que llegaba una fracción de segundo antes de que una entrega en
-- curso terminara de confirmar podía bloquear para siempre el registro de
-- esa entrega real: `simplifica_evaluation_callbacks` quedaba `dead_letter`
-- aunque SIMPLIFICA ya hubiera recibido y procesado el resultado
-- correctamente (caso real: commercialCheckId f6268c09-353e-49f5-bece-
-- 98d59051a812, 2026-07-28 03:34).
--
-- 'applied' es la única verdad que debe ser única por event_id (nunca
-- reenviar dos veces un resultado ya entregado). 'discarded' es solo
-- auditoría (sección 9.4: "se ignora y audita") — puede repetirse sin
-- bloquear jamás el registro de una entrega genuina posterior.

ALTER TABLE simplifica_processed_events
  DROP CONSTRAINT simplifica_processed_events_pkey;

ALTER TABLE simplifica_processed_events
  ADD COLUMN id bigserial;

ALTER TABLE simplifica_processed_events
  ADD PRIMARY KEY (id);

CREATE UNIQUE INDEX simplifica_processed_events_applied_uq
  ON simplifica_processed_events (event_id)
  WHERE outcome = 'applied';
