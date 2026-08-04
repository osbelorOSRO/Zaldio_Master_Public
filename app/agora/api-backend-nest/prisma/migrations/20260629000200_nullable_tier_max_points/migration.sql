-- Permite que el tramo superior tenga max_points NULL (tope abierto: 100+ puntos)
ALTER TABLE "commission_point_tier" ALTER COLUMN "max_points" DROP NOT NULL;

-- Actualiza el índice para eliminar max_points (ya no es siempre NOT NULL)
DROP INDEX IF EXISTS "idx_commission_point_tier_active_range";
CREATE INDEX "idx_commission_point_tier_active_range" ON "commission_point_tier"("active", "min_points");
