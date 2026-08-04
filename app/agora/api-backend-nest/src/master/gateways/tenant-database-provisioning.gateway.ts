import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { Client } from 'pg';

/**
 * Gateway de infraestructura (no repository): cada metodo abre su propia
 * conexion pg.Client efimera hacia una base de datos que el propio flujo de
 * provisioning esta creando en ese momento (la DB de mantenimiento, o la DB
 * de un tenant recien creado). No hay una unica DB "propia" de este gateway
 * como en MasterDatabaseService, por eso no es un repository de dominio.
 */

export type PendingMigration = { name: string; sql: string };

@Injectable()
export class TenantDatabaseProvisioningGateway {
  async ensureDatabaseExists(
    maintenanceConnectionString: string,
    databaseName: string,
  ): Promise<{ alreadyExisted: boolean }> {
    const client = new Client({
      connectionString: maintenanceConnectionString,
    });

    try {
      await client.connect();
      const existing = await client.query<{ datname: string }>(
        'SELECT datname FROM pg_database WHERE datname = $1',
        [databaseName],
      );

      if (existing.rowCount === 0) {
        await client.query(`CREATE DATABASE "${databaseName}"`);
        return { alreadyExisted: false };
      }
      return { alreadyExisted: true };
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  async applyPendingMigrations(
    tenantDbConnectionString: string,
    availableMigrations: PendingMigration[],
  ): Promise<void> {
    const client = new Client({ connectionString: tenantDbConnectionString });

    try {
      await client.connect();
      await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";');
      await this.ensurePrismaMigrationsTable(client);

      const appliedRows = await client.query<{ migration_name: string }>(
        'SELECT migration_name FROM "_prisma_migrations"',
      );
      const applied = new Set(
        appliedRows.rows.map((row) => row.migration_name),
      );

      for (const migration of availableMigrations) {
        if (applied.has(migration.name)) continue;

        await client.query(migration.sql);
        await client.query(
          `
            INSERT INTO "_prisma_migrations" (
              id,
              checksum,
              finished_at,
              migration_name,
              logs,
              rolled_back_at,
              started_at,
              applied_steps_count
            )
            VALUES ($1, $2, NOW(), $3, '', NULL, NOW(), 1)
          `,
          [randomUUID(), sha256(migration.sql), migration.name],
        );
      }
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async ensurePrismaMigrationsTable(client: Client): Promise<void> {
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        id                      VARCHAR(36) PRIMARY KEY,
        checksum                VARCHAR(64) NOT NULL,
        finished_at             TIMESTAMPTZ,
        migration_name          VARCHAR(255) NOT NULL,
        logs                    TEXT,
        rolled_back_at          TIMESTAMPTZ,
        started_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        applied_steps_count     INTEGER NOT NULL DEFAULT 0
      );
    `);
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "_prisma_migrations_name_key"
      ON "_prisma_migrations"(migration_name);
    `);
  }

  async seedSuperadminUser(
    tenantDbConnectionString: string,
    params: { adminUsername: string; tokenHash: string; expiresAt: Date },
  ): Promise<void> {
    const client = new Client({ connectionString: tenantDbConnectionString });
    try {
      await client.connect();

      // Ensure superadmin role exists (migrations create the table, not the row)
      let roleResult = await client.query<{ id: number }>(
        `SELECT id FROM "rol" WHERE nombre = 'superadmin' LIMIT 1`,
      );
      if ((roleResult.rowCount ?? 0) === 0) {
        roleResult = await client.query<{ id: number }>(
          `INSERT INTO "rol" (nombre) VALUES ('superadmin') RETURNING id`,
        );
      }
      const roleId = roleResult.rows[0]!.id;

      await client.query(
        `INSERT INTO "usuarios" (
          id, username, password, token_2fa, rol_id,
          nombre, apellido, run, telefono, email,
          invitation_token, invitation_expires_at, invitation_attempts,
          login_attempts, bloqueado, cancelado, protegido,
          creado_en, actualizado_en
        ) VALUES (
          uuid_generate_v4(), $1, '', '', $2,
          '', '', '', '', '',
          $3, $4, 0,
          0, false, false, true,
          NOW(), NOW()
        ) ON CONFLICT (username) DO NOTHING`,
        [params.adminUsername, roleId, params.tokenHash, params.expiresAt],
      );
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}

const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');
