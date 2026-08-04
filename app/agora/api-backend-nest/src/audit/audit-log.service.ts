import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  AuditLogRepository,
  AuditClient,
} from './repositories/audit-log.repository';

type TenantAuditEntry = {
  actorUserId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class AuditLogService {
  constructor(private readonly repo: AuditLogRepository) {}

  async append(entry: TenantAuditEntry, tx?: AuditClient): Promise<void> {
    await this.repo.insert(
      {
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: (entry.metadata ?? {}) as Prisma.InputJsonValue,
      },
      tx,
    );
  }
}
