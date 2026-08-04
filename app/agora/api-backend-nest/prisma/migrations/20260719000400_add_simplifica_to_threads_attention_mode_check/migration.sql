-- SIMPLIFICA — sección 23.2 punto 20 del diseño técnico ("Valor SIMPLIFICA
-- en ATTENTION_MODES"). El diseño técnico (sección 16.11.1) asumía que
-- `threads.attention_mode` era una columna libre sin validación a nivel de
-- BD ("no un enum de base de datos") — verificado en la BD real, eso es
-- incorrecto: existe un CHECK constraint (`threads_attention_mode_check`)
-- que hoy solo permite N8N/HUMAN/SYSTEM. Sin este cambio, cualquier UPDATE
-- que intente attention_mode = 'SIMPLIFICA' (p.ej. desde
-- decisions/commit, sección 16.10) fallaría en runtime.
ALTER TABLE threads
  DROP CONSTRAINT IF EXISTS threads_attention_mode_check;

ALTER TABLE threads
  ADD CONSTRAINT threads_attention_mode_check
  CHECK (attention_mode::text = ANY (ARRAY[
    'N8N', 'HUMAN', 'SYSTEM', 'SIMPLIFICA'
  ]::text[]));
