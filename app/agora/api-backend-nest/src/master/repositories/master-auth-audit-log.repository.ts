import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/master-client';
import { MasterPrismaService } from '../master-prisma.service';

export type MasterAuditClient = MasterPrismaService | Prisma.TransactionClient;

export type MasterAuthAuditEntryRow = {
  actorUserId: number | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadataJson: string;
};

@Injectable()
export class MasterAuthAuditLogRepository {
  constructor(private readonly prisma: MasterPrismaService) {}

  async insert(
    entry: MasterAuthAuditEntryRow,
    tx?: MasterAuditClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    await client.$executeRawUnsafe(
      `
        INSERT INTO master_audit_log (
          actor_user_id,
          action,
          entity_type,
          entity_id,
          metadata
        )
        VALUES ($1, $2, $3, $4, $5::jsonb)
      `,
      entry.actorUserId,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.metadataJson,
    );
  }
}
