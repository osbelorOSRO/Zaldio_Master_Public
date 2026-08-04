import { Injectable } from '@nestjs/common';
import { MasterDatabaseService } from '../master-database.service';

export type MasterAuditLogInsert = {
  actorUserId: number | null;
  action: string;
  tenantId: string | null;
  entityType: string;
  entityId: string | null;
  metadataJson: string;
};

@Injectable()
export class MasterAuditLogRepository {
  constructor(private readonly db: MasterDatabaseService) {}

  async insert(entry: MasterAuditLogInsert): Promise<void> {
    await this.db.query(
      `
        INSERT INTO master_audit_log (
          actor_user_id,
          action,
          tenant_id,
          entity_type,
          entity_id,
          metadata
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb)
      `,
      [
        entry.actorUserId,
        entry.action,
        entry.tenantId,
        entry.entityType,
        entry.entityId,
        entry.metadataJson,
      ],
    );
  }
}
