ALTER TABLE "sesion"
ADD COLUMN "jti" VARCHAR(36),
ADD COLUMN "jwt_expires_at" TIMESTAMP(6);

CREATE UNIQUE INDEX "sesion_jti_key" ON "sesion"("jti");
