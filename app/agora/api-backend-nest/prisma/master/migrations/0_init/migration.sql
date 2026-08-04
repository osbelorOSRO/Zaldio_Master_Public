-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "usuarios" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "token_2fa" TEXT NOT NULL,
    "rol_id" INTEGER,
    "nombre" TEXT,
    "apellido" TEXT,
    "run" TEXT,
    "telefono" TEXT,
    "email" TEXT,
    "creado_en" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "creado_por_id" INTEGER,
    "actualizado_en" TIMESTAMPTZ(6),
    "actualizado_por_id" INTEGER,
    "invitation_token" TEXT,
    "invitation_expires_at" TIMESTAMPTZ(6),
    "invitation_attempts" INTEGER NOT NULL DEFAULT 0,
    "reset_token" TEXT,
    "reset_token_expires" TIMESTAMPTZ(6),
    "mfa_bypass_token" TEXT,
    "mfa_new_secret" TEXT,
    "mfa_reset_expires" TIMESTAMPTZ(6),
    "login_attempts" INTEGER NOT NULL DEFAULT 0,
    "bloqueado" BOOLEAN NOT NULL DEFAULT false,
    "bloqueado_en" TIMESTAMPTZ(6),
    "cancelado" BOOLEAN NOT NULL DEFAULT false,
    "protegido" BOOLEAN NOT NULL DEFAULT false,
    "photo_url" VARCHAR(500),

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rol" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "creado_en" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "creado_por_id" INTEGER,
    "actualizado_en" TIMESTAMPTZ(6),
    "actualizado_por_id" INTEGER,

    CONSTRAINT "rol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permiso" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,

    CONSTRAINT "permiso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rol_permiso" (
    "rol_id" INTEGER NOT NULL,
    "permiso_id" INTEGER NOT NULL,

    CONSTRAINT "rol_permiso_pkey" PRIMARY KEY ("rol_id","permiso_id")
);

-- CreateTable
CREATE TABLE "sesion" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "ip" TEXT NOT NULL,
    "userAgent" TEXT NOT NULL,
    "horaLogin" TIMESTAMP(3) NOT NULL,
    "ultimaInteraccion" TIMESTAMP(3) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    "jti" VARCHAR(36),
    "jwt_expires_at" TIMESTAMP(6),

    CONSTRAINT "sesion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant" (
    "id" VARCHAR(30) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "subdomain" VARCHAR(120) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'active',
    "db_mode" VARCHAR(20) NOT NULL DEFAULT 'internal',
    "operational_db_name" VARCHAR(120),
    "operational_db_host" VARCHAR(255),
    "backend_url" TEXT,
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_runtime" (
    "tenant_id" VARCHAR(30) NOT NULL,
    "frontend_public_url" TEXT,
    "websocket_public_url" TEXT,
    "wa_public_url" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_runtime_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateTable
CREATE TABLE "tenant_phone" (
    "tenant_id" VARCHAR(30) NOT NULL,
    "phone_e164" VARCHAR(20) NOT NULL,
    "label" VARCHAR(120),
    "session_id" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_phone_pkey" PRIMARY KEY ("tenant_id","phone_e164")
);

-- CreateTable
CREATE TABLE "tenant_wa_session" (
    "tenant_id" VARCHAR(30) NOT NULL,
    "session_id" VARCHAR(120) NOT NULL,
    "auth_folder" TEXT NOT NULL,
    "backend_url" TEXT,
    "started" BOOLEAN NOT NULL DEFAULT false,
    "phase" VARCHAR(40) NOT NULL DEFAULT 'UNKNOWN',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "health" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_wa_session_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "master_audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_user_id" INTEGER,
    "tenant_id" VARCHAR(30),
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(60) NOT NULL,
    "entity_id" VARCHAR(120),
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "master_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_username_uidx" ON "usuarios"("username");

-- CreateIndex
CREATE UNIQUE INDEX "rol_nombre_uidx" ON "rol"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "permiso_nombre_uidx" ON "permiso"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "sesion_jti_key" ON "sesion"("jti");

-- CreateIndex
CREATE INDEX "sesion_usuario_id_idx" ON "sesion"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_subdomain_key" ON "tenant"("subdomain");

-- CreateIndex
CREATE INDEX "tenant_status_idx" ON "tenant"("status");

-- CreateIndex
CREATE INDEX "tenant_wa_session_tenant_idx" ON "tenant_wa_session"("tenant_id");

-- CreateIndex
CREATE INDEX "master_audit_log_occurred_at_idx" ON "master_audit_log"("occurred_at" DESC);

-- CreateIndex
CREATE INDEX "master_audit_log_tenant_idx" ON "master_audit_log"("tenant_id", "occurred_at" DESC);

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "rol"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "fk_usuario_creado_por" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "fk_usuario_actualizado_por" FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "rol" ADD CONSTRAINT "fk_rol_creado_por" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "rol" ADD CONSTRAINT "fk_rol_actualizado_por" FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "rol"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_permiso_id_fkey" FOREIGN KEY ("permiso_id") REFERENCES "permiso"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sesion" ADD CONSTRAINT "sesion_usuarioid_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_runtime" ADD CONSTRAINT "tenant_runtime_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tenant_phone" ADD CONSTRAINT "tenant_phone_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tenant_wa_session" ADD CONSTRAINT "tenant_wa_session_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- CreateIndex (parcial, no modelable en el schema DSL de Prisma)
CREATE UNIQUE INDEX "tenant_phone_session_id_uidx" ON "tenant_phone"("session_id") WHERE "session_id" IS NOT NULL;

-- CheckConstraint (no modelable en el schema DSL de Prisma)
ALTER TABLE "tenant" ADD CONSTRAINT "tenant_status_chk" CHECK (status IN ('active', 'suspended', 'archived'));
ALTER TABLE "tenant" ADD CONSTRAINT "tenant_db_mode_chk" CHECK (db_mode IN ('internal', 'external'));

