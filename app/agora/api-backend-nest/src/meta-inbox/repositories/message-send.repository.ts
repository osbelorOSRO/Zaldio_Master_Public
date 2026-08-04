import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

/** Acceso SQL para persistencia de mensajes salientes + lookups de contexto de envio. */
@Injectable()
export class MessageSendRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx));
  }

  async insertOutgoingThreadMessage(
    input: {
      sessionId: string;
      externalEventId: string;
      messageExternalId: string | null;
      actorExternalId: string;
      provider: 'META' | 'BAILEYS' | 'FCA';
      objectType: string;
      sourceChannel: string | null;
      contentText: string;
      contentJson: Record<string, unknown>;
      inReplyToExternalEventId: string | null;
      status: string;
      occurredAt: Date;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const affectedRows = await client.$executeRawUnsafe(
      `INSERT INTO thread_messages (
        session_id, external_event_id, message_external_id, actor_external_id,
        provider, object_type, source_channel, event_kind, direction,
        content_text, content_json, in_reply_to_external_event_id, status, occurred_at, received_at, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, 'message', 'OUTGOING',
        $8, $9::jsonb, $10, $11, $12, now(), now(), now()
      )
      ON CONFLICT (external_event_id) DO NOTHING`,
      input.sessionId,
      input.externalEventId,
      input.messageExternalId,
      input.actorExternalId,
      input.provider,
      input.objectType,
      input.sourceChannel,
      input.contentText,
      JSON.stringify(input.contentJson),
      input.inReplyToExternalEventId,
      input.status,
      input.occurredAt,
    );
    return Number(affectedRows) > 0;
  }

  async updateOutgoingThreadMessageDelivery(
    input: {
      externalEventId: string;
      messageExternalId: string | null;
      contentJson: Record<string, unknown>;
      status: string;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE thread_messages
       SET
         message_external_id = COALESCE($2, message_external_id),
         content_json = $3::jsonb,
         status = $4,
         updated_at = now()
       WHERE external_event_id = $1`,
      input.externalEventId,
      input.messageExternalId,
      JSON.stringify(input.contentJson),
      input.status,
    );
  }

  async findOutgoingThreadMessage(
    externalEventId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<{
    externalEventId: string;
    messageExternalId: string | null;
    status: string;
    occurredAt: Date;
    inReplyToExternalEventId: string | null;
    contentJson: Record<string, unknown> | null;
  } | null> {
    const rows = await client.$queryRawUnsafe<
      Array<{
        externalEventId: string;
        messageExternalId: string | null;
        status: string;
        occurredAt: Date;
        inReplyToExternalEventId: string | null;
        contentJson: Record<string, unknown> | null;
      }>
    >(
      `SELECT
         external_event_id AS "externalEventId",
         message_external_id AS "messageExternalId",
         status,
         occurred_at AS "occurredAt",
         in_reply_to_external_event_id AS "inReplyToExternalEventId",
         content_json AS "contentJson"
       FROM thread_messages
       WHERE external_event_id = $1
       LIMIT 1`,
      externalEventId,
    );
    return rows[0] ?? null;
  }

  async findAssignedUserId(sessionId: string): Promise<number | null> {
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{ assignedUserId: number | null }>
    >(
      `SELECT assigned_user_id AS "assignedUserId" FROM threads WHERE session_id = $1 LIMIT 1`,
      sessionId,
    );
    return rows[0]?.assignedUserId ?? null;
  }

  async findLastIncomingExternalEventId(
    sessionId: string,
  ): Promise<string | null> {
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{ externalEventId: string }>
    >(
      `SELECT external_event_id AS "externalEventId"
       FROM thread_messages
       WHERE session_id = $1 AND direction = 'INCOMING'
       ORDER BY occurred_at DESC
       LIMIT 1`,
      sessionId,
    );
    return rows[0]?.externalEventId || null;
  }

  async findLastIncomingContext(sessionId: string): Promise<{
    externalEventId: string;
    occurredAt: Date;
  } | null> {
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{ externalEventId: string; occurredAt: Date }>
    >(
      `SELECT
         external_event_id AS "externalEventId",
         occurred_at AS "occurredAt"
       FROM thread_messages
       WHERE session_id = $1 AND direction = 'INCOMING'
       ORDER BY occurred_at DESC
       LIMIT 1`,
      sessionId,
    );
    return rows[0] ?? null;
  }

  async findFcaThreadId(actorExternalId: string): Promise<string | null> {
    const rows = (await this.prisma.$queryRawUnsafe(
      `SELECT payload->>'threadID' AS thread_id
       FROM event_history
       WHERE actor_external_id = $1
         AND provider = 'FCA'
         AND object_type = 'FACEBOOK'
       ORDER BY occurred_at DESC
       LIMIT 1`,
      actorExternalId,
    )) as Array<{ thread_id: string | null }>;
    return rows[0]?.thread_id || null;
  }

  async findThreadIdBySessionId(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<string | null> {
    const rows = await client.$queryRawUnsafe<Array<{ threadId: string }>>(
      `SELECT id::text AS "threadId"
       FROM threads
       WHERE session_id = $1
       LIMIT 1`,
      sessionId,
    );
    return rows[0]?.threadId ?? null;
  }
}
