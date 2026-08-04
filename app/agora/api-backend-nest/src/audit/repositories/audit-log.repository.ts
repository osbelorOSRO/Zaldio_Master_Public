import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export type AuditClient =
  PrismaService | Prisma.TransactionClient | PrismaClient;

export type TenantAuditEntryRow = {
  actorUserId: number | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Prisma.InputJsonValue;
};

@Injectable()
export class AuditLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async insert(entry: TenantAuditEntryRow, tx?: AuditClient): Promise<void> {
    const client = tx ?? this.prisma;
    await client.audit_log.create({
      data: {
        actor_user_id: entry.actorUserId,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId,
        metadata: entry.metadata,
      },
    });
  }
}
