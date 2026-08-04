-- disable_transactions
-- ALTER TYPE ADD VALUE cannot run inside a transaction on PostgreSQL < 12.
-- IF NOT EXISTS makes this idempotent (safe to re-run).
-- SIMPLIFICA — sección 23.2 punto 23 del diseño técnico: lead_lost_at_stage
-- necesita distinguir "el hilo se perdió mientras lo manejaba SIMPLIFICA".
ALTER TYPE "lead_lost_at_stage" ADD VALUE IF NOT EXISTS 'SIMPLIFICA';
