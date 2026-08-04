import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import type { MessageRow } from '../services/thread-event.service';

export type ThreadEventRow = {
  sessionId: string;
  threadId: string | null;
  actorExternalId: string;
  objectType: string;
  eventType: string;
  eventSource: string;
  fromValue: string | null;
  toValue: string | null;
  userId: string | null;
  username: string | null;
  externalEventId: string | null;
  messageExternalId: string | null;
  direction: string | null;
  provider: string | null;
  sourceChannel: string | null;
  metadataJson: string | null;
  occurredAt: Date;
  dedupeKey: string | null;
};

/**
 * Unico punto de acceso SQL para thread_events / thread_messages (lectura).
 * Sin logica de negocio: normalizacion/legacy-shape vive en ThreadEventService.
 */
@Injectable()
export class ThreadEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  async insertThreadEvent(
    row: ThreadEventRow,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `
      INSERT INTO thread_events (
        session_id, thread_id, actor_external_id, object_type, event_type,
        event_source, from_value, to_value, user_id, username,
        external_event_id, message_external_id, direction, provider,
        source_channel, metadata, occurred_at, dedupe_key
      ) VALUES (
        $1, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, COALESCE($16::jsonb, '{}'::jsonb), $17, $18
      )
      ON CONFLICT (dedupe_key) DO NOTHING
    `,
      row.sessionId,
      row.threadId,
      row.actorExternalId,
      row.objectType,
      row.eventType,
      row.eventSource,
      row.fromValue,
      row.toValue,
      row.userId,
      row.username,
      row.externalEventId,
      row.messageExternalId,
      row.direction,
      row.provider,
      row.sourceChannel,
      row.metadataJson,
      row.occurredAt,
      row.dedupeKey,
    );
  }

  listMessages(
    sessionId: string,
    includeSystem: boolean,
  ): Promise<MessageRow[]> {
    return this.prisma.$queryRawUnsafe<MessageRow[]>(
      `
      SELECT
        external_event_id AS "externalEventId",
        message_external_id AS "messageExternalId",
        session_id AS "sessionId",
        actor_external_id AS "actorExternalId",
        object_type AS "objectType",
        event_kind AS "eventKind",
        direction,
        content_text AS "contentText",
        content_json AS "contentJson",
        status,
        occurred_at AS "occurredAt"
      FROM thread_messages
      WHERE session_id = $1
        AND ($2::boolean = true OR direction <> 'SYSTEM' OR event_kind = 'bootstrap_greeting')
      ORDER BY occurred_at ASC
      LIMIT 1000
    `,
      sessionId,
      includeSystem,
    );
  }
}
