import { Injectable } from '@nestjs/common';
import { MasterDatabaseService } from '../master-database.service';
import { TenantPhoneRow, TenantRow, TenantWaSessionRow } from '../master.types';

const TENANT_SELECT = `
  SELECT
    t.id,
    t.name,
    t.subdomain,
    t.status,
    t.db_mode,
    t.operational_db_name,
    t.operational_db_host,
    t.backend_url,
    t.notes,
    t.archived_at,
    t.created_at,
    t.updated_at,
    tr.frontend_public_url,
    tr.websocket_public_url,
    tr.wa_public_url
  FROM tenant t
  LEFT JOIN tenant_runtime tr
    ON tr.tenant_id = t.id
`;

export type TenantInsertFields = {
  id: string;
  name: string;
  subdomain: string;
  dbMode: string;
  operationalDbName: string | null;
  operationalDbHost: string | null;
  backendUrl: string | null;
  notes: string | null;
};

export type TenantUpdateFields = Partial<{
  name: string;
  subdomain: string;
  db_mode: string;
  operational_db_name: string | null;
  operational_db_host: string | null;
  backend_url: string | null;
  notes: string | null;
}>;

@Injectable()
export class MasterTenantsRepository {
  constructor(private readonly db: MasterDatabaseService) {}

  async findAllOrderedByCreatedAt(): Promise<TenantRow[]> {
    const result = await this.db.query<TenantRow>(
      `${TENANT_SELECT} ORDER BY t.created_at DESC`,
    );
    return result.rows;
  }

  async findById(id: string): Promise<TenantRow | undefined> {
    const result = await this.db.query<TenantRow>(
      `${TENANT_SELECT} WHERE t.id = $1`,
      [id],
    );
    return result.rows[0];
  }

  async findByIdOrSubdomain(
    id: string,
    subdomain: string,
  ): Promise<Array<{ id: string; subdomain: string }>> {
    const result = await this.db.query<{ id: string; subdomain: string }>(
      `
        SELECT id, subdomain
        FROM tenant
        WHERE id = $1 OR subdomain = $2
        LIMIT 1
      `,
      [id, subdomain],
    );
    return result.rows;
  }

  async insertTenant(fields: TenantInsertFields): Promise<void> {
    await this.db.query(
      `
        INSERT INTO tenant (
          id,
          name,
          subdomain,
          status,
          db_mode,
          operational_db_name,
          operational_db_host,
          backend_url,
          notes
        )
        VALUES ($1, $2, $3, 'active', $4, $5, $6, $7, $8)
      `,
      [
        fields.id,
        fields.name,
        fields.subdomain,
        fields.dbMode,
        fields.operationalDbName,
        fields.operationalDbHost,
        fields.backendUrl,
        fields.notes,
      ],
    );
  }

  async updateTenant(id: string, fields: TenantUpdateFields): Promise<void> {
    const entries = Object.entries(fields).filter(
      ([, value]) => value !== undefined,
    );
    if (entries.length === 0) return;

    const params: unknown[] = [];
    const sets = entries.map(([column, value]) => {
      params.push(value);
      return `${column} = $${params.length}`;
    });
    params.push(id);

    await this.db.query(
      `
        UPDATE tenant
        SET ${sets.join(', ')}, updated_at = NOW()
        WHERE id = $${params.length}
      `,
      params,
    );
  }

  async updateStatus(
    id: string,
    status: string,
  ): Promise<TenantRow | undefined> {
    const result = await this.db.query<TenantRow>(
      `
        UPDATE tenant
        SET
          status = $2,
          archived_at = CASE WHEN $2 = 'archived' THEN NOW() ELSE NULL END,
          updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [id, status],
    );
    return result.rows[0];
  }

  async upsertRuntime(
    tenantId: string,
    values: {
      frontendPublicUrl: string | null;
      websocketPublicUrl: string | null;
      waPublicUrl: string | null;
    },
  ): Promise<void> {
    await this.db.query(
      `
        INSERT INTO tenant_runtime (
          tenant_id,
          frontend_public_url,
          websocket_public_url,
          wa_public_url
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (tenant_id)
        DO UPDATE SET
          frontend_public_url = COALESCE(EXCLUDED.frontend_public_url, tenant_runtime.frontend_public_url),
          websocket_public_url = COALESCE(EXCLUDED.websocket_public_url, tenant_runtime.websocket_public_url),
          wa_public_url = COALESCE(EXCLUDED.wa_public_url, tenant_runtime.wa_public_url),
          updated_at = NOW()
      `,
      [
        tenantId,
        values.frontendPublicUrl,
        values.websocketPublicUrl,
        values.waPublicUrl,
      ],
    );
  }

  async findPhones(tenantId: string): Promise<TenantPhoneRow[]> {
    const result = await this.db.query<TenantPhoneRow>(
      `
        SELECT
          tenant_id,
          phone_e164,
          label,
          session_id,
          created_at,
          updated_at
        FROM tenant_phone
        WHERE tenant_id = $1
        ORDER BY phone_e164 ASC
      `,
      [tenantId],
    );
    return result.rows;
  }

  async deleteAllPhones(tenantId: string): Promise<void> {
    await this.db.query('DELETE FROM tenant_phone WHERE tenant_id = $1', [
      tenantId,
    ]);
  }

  // tenant_phone.session_id tiene un índice único (parcial, WHERE NOT NULL):
  // una sesión de WhatsApp solo puede estar ligada a un teléfono a la vez.
  // Si esta sesión ya estaba ligada a OTRO teléfono, hay que liberarla ahí
  // primero — si no, el INSERT/UPDATE de abajo choca contra esa fila vieja
  // (ON CONFLICT solo cubre la PK tenant_id+phone_e164, no este índice).
  async releasePhoneSession(
    sessionId: string,
    excludeTenantId: string,
    excludePhone: string,
  ): Promise<void> {
    await this.db.query(
      `
        UPDATE tenant_phone
        SET session_id = NULL, updated_at = NOW()
        WHERE session_id = $1
          AND NOT (tenant_id = $2 AND phone_e164 = $3)
      `,
      [sessionId, excludeTenantId, excludePhone],
    );
  }

  async upsertPhone(
    tenantId: string,
    phone: string,
    label: string | null,
    sessionId: string | null,
  ): Promise<void> {
    await this.db.query(
      `
        INSERT INTO tenant_phone (
          tenant_id,
          phone_e164,
          label,
          session_id
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (tenant_id, phone_e164)
        DO UPDATE SET
          label = EXCLUDED.label,
          session_id = EXCLUDED.session_id,
          updated_at = NOW()
      `,
      [tenantId, phone, label, sessionId],
    );
  }

  async findPersistedSessions(tenantId: string): Promise<TenantWaSessionRow[]> {
    const result = await this.db.query<TenantWaSessionRow>(
      `
        SELECT
          tenant_id,
          session_id,
          auth_folder,
          backend_url,
          started,
          phase,
          is_default,
          health,
          created_at,
          updated_at
        FROM tenant_wa_session
        WHERE tenant_id = $1
        ORDER BY is_default DESC, session_id ASC
      `,
      [tenantId],
    );
    return result.rows;
  }

  async upsertWaSession(fields: {
    tenantId: string;
    sessionId: string;
    authFolder: string;
    backendUrl: string | null;
    started: boolean;
    phase: string;
    isDefault: boolean;
    healthJson: string | null;
  }): Promise<void> {
    await this.db.query(
      `
        INSERT INTO tenant_wa_session (
          tenant_id,
          session_id,
          auth_folder,
          backend_url,
          started,
          phase,
          is_default,
          health
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (session_id)
        DO UPDATE SET
          tenant_id = EXCLUDED.tenant_id,
          auth_folder = EXCLUDED.auth_folder,
          backend_url = EXCLUDED.backend_url,
          started = EXCLUDED.started,
          phase = EXCLUDED.phase,
          is_default = EXCLUDED.is_default,
          health = EXCLUDED.health,
          updated_at = NOW()
      `,
      [
        fields.tenantId,
        fields.sessionId,
        fields.authFolder,
        fields.backendUrl,
        fields.started,
        fields.phase,
        fields.isDefault,
        fields.healthJson,
      ],
    );
  }

  async deletePersistedSession(
    tenantId: string,
    sessionId: string,
  ): Promise<void> {
    await this.db.query(
      `
        DELETE FROM tenant_wa_session
        WHERE tenant_id = $1 AND session_id = $2
      `,
      [tenantId, sessionId],
    );
  }

  async clearPhoneSession(tenantId: string, sessionId: string): Promise<void> {
    await this.db.query(
      `
        UPDATE tenant_phone
        SET session_id = NULL, updated_at = NOW()
        WHERE tenant_id = $1 AND session_id = $2
      `,
      [tenantId, sessionId],
    );
  }
}
