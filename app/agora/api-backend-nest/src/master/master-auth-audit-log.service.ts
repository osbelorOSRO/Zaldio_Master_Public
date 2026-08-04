import { Injectable } from '@nestjs/common';
import {
  MasterAuthAuditLogRepository,
  MasterAuditClient,
} from './repositories/master-auth-audit-log.repository';

type MasterAuthAuditEntry = {
  actorUserId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class MasterAuthAuditLogService {
  constructor(private readonly repo: MasterAuthAuditLogRepository) {}

  async append(
    entry: MasterAuthAuditEntry,
    tx?: MasterAuditClient,
  ): Promise<void> {
    await this.repo.insert(
      {
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadataJson: JSON.stringify(entry.metadata ?? {}),
      },
      tx,
    );
  }
}
