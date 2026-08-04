-- Frente 1 de "salida de N8N, datos de contacto y análisis de lead"
-- (alcance en Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md,
-- 2026-08-01): N8N se retira del todo de la lógica de delegación, no solo
-- se desactiva. automation_enabled/automation_webhook_url ya no tienen
-- ningún lector en el código (thread-msg-delegation.processor.ts y el
-- ternario de incoming-message-persistence.service.ts dejaron de usarlos)
-- — se eliminan las columnas, no se dejan en false/null.

ALTER TABLE integration_config
  DROP COLUMN IF EXISTS automation_enabled,
  DROP COLUMN IF EXISTS automation_webhook_url;
