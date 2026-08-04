-- Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
-- (Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md,
-- 2026-08-01): backend ahora completa datos de contacto desde
-- retrieveSubscriber (APIX) cuando el RUT del cliente se evalúa. La comuna
-- ya venía en el payload crudo (subscription.address.communeValue/commune)
-- pero no había dónde persistirla — address/region ya existían, comuna no.

ALTER TABLE meta_inbox_contacts
  ADD COLUMN IF NOT EXISTS comuna VARCHAR(120);
