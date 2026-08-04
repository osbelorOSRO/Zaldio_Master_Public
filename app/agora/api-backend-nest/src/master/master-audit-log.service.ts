import { Injectable } from '@nestjs/common';
import { MasterAuditLogRepository } from './repositories/master-audit-log.repository';

type MasterAuditEntry = {
  actorUserId?: number | null;
  action: string;
  tenantId?: string | null;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class MasterAuditLogService {
  constructor(private readonly repo: MasterAuditLogRepository) {}

  async append(entry: MasterAuditEntry): Promise<void> {
    await this.repo.insert({
      actorUserId: entry.actorUserId ?? null,
      action: entry.action,
      tenantId: entry.tenantId ?? null,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadataJson: JSON.stringify(entry.metadata ?? {}),
    });
  }
}
