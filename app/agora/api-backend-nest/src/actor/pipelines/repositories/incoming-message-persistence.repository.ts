import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

const INSERT_THREAD_MESSAGE_SQL = `INSERT INTO thread_messages (
        session_id, external_event_id, message_external_id, actor_external_id,
        provider, object_type, source_channel, event_kind, direction,
        content_text, content_json, status, occurred_at, received_at, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8, $9,
        $10, $11::jsonb, 'received', $12, now(), now(), now()
      )
      ON CONFLICT (external_event_id) DO NOTHING
      RETURNING external_event_id AS "externalEventId"`;

@Injectable()
export class IncomingMessagePersistenceRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  insertThreadMessage(input: {
    sessionId: string;
    externalEventId: string;
    messageExternalId: string | null;
    actorExternalId: string;
    provider: string;
    objectType: string;
    sourceChannel: string | null;
    eventKind: string;
    direction: string;
    contentText: string | null;
    contentJson: unknown;
    occurredAt: Date;
    client?: PrismaService | Prisma.TransactionClient;
  }): Promise<Array<{ externalEventId: string }>> {
    const client = input.client ?? this.prisma;
    return client.$queryRawUnsafe<Array<{ externalEventId: string }>>(
      INSERT_THREAD_MESSAGE_SQL,
      input.sessionId,
      input.externalEventId,
      input.messageExternalId,
      input.actorExternalId,
      input.provider,
      input.objectType,
      input.sourceChannel,
      input.eventKind,
      input.direction,
      input.contentText,
      JSON.stringify(input.contentJson),
      input.occurredAt,
    );
  }

  async upsertThreadRecord(input: {
    sessionId: string;
    actorExternalId: string;
    objectType: string;
    sourceChannel: string | null;
    lastMessageText: string | null;
    lastDirection: 'INCOMING' | 'OUTGOING' | 'SYSTEM';
    lastMessageAt: Date;
    legacyMetadataJson: string | null;
    threadMetadataJson: string | null;
    attentionMode: string;
    fcaSessionId: string | null;
    client?: PrismaService | Prisma.TransactionClient;
  }): Promise<void> {
    const client = input.client ?? this.prisma;
    await client.$executeRawUnsafe(
      `INSERT INTO threads (
        session_id, actor_external_id, object_type, source_channel,
        last_message_text, last_direction, last_message_at,
        last_incoming_at, last_outgoing_at, metadata, updated_at,
        attention_mode, fca_session_id
      ) VALUES (
        $1, $2, $3, $4, $5, $6::varchar(16), $7::timestamptz,
        CASE WHEN $6::varchar(16) = 'INCOMING' THEN $7::timestamptz ELSE NULL::timestamptz END,
        CASE WHEN $6::varchar(16) = 'OUTGOING' THEN $7::timestamptz ELSE NULL::timestamptz END,
        CASE
          WHEN $8::jsonb IS NULL AND $9::jsonb IS NULL THEN '{}'::jsonb
          WHEN $8::jsonb IS NULL THEN $9::jsonb
          WHEN $9::jsonb IS NULL THEN jsonb_build_object('legacy', $8::jsonb)
          ELSE jsonb_build_object('legacy', $8::jsonb) || $9::jsonb
        END,
        now(),
        $10::varchar(32),
        $11::varchar(64)
      )
      ON CONFLICT (session_id)
      DO UPDATE SET
        actor_external_id = EXCLUDED.actor_external_id,
        object_type = EXCLUDED.object_type,
        source_channel = COALESCE(EXCLUDED.source_channel, threads.source_channel),
        fca_session_id = COALESCE(threads.fca_session_id, EXCLUDED.fca_session_id),
        last_message_text = CASE
          WHEN EXCLUDED.last_direction IN ('INCOMING', 'OUTGOING')
            AND (threads.last_message_at IS NULL OR EXCLUDED.last_message_at >= threads.last_message_at)
          THEN EXCLUDED.last_message_text
          ELSE threads.last_message_text
        END,
        last_direction = CASE
          WHEN EXCLUDED.last_direction IN ('INCOMING', 'OUTGOING')
            AND (threads.last_message_at IS NULL OR EXCLUDED.last_message_at >= threads.last_message_at)
          THEN EXCLUDED.last_direction
          ELSE threads.last_direction
        END,
        last_message_at = CASE
          WHEN EXCLUDED.last_direction IN ('INCOMING', 'OUTGOING')
          THEN GREATEST(COALESCE(threads.last_message_at, EXCLUDED.last_message_at), EXCLUDED.last_message_at)
          ELSE threads.last_message_at
        END,
        last_incoming_at = CASE
          WHEN EXCLUDED.last_direction = 'INCOMING'
          THEN GREATEST(COALESCE(threads.last_incoming_at, EXCLUDED.last_message_at), EXCLUDED.last_message_at)
          ELSE threads.last_incoming_at
        END,
        last_outgoing_at = CASE
          WHEN EXCLUDED.last_direction = 'OUTGOING'
          THEN GREATEST(COALESCE(threads.last_outgoing_at, EXCLUDED.last_message_at), EXCLUDED.last_message_at)
          ELSE threads.last_outgoing_at
        END,
        metadata = CASE
          WHEN $8::jsonb IS NULL AND $9::jsonb IS NULL THEN threads.metadata
          WHEN EXCLUDED.last_direction IN ('INCOMING', 'OUTGOING')
            AND (threads.last_message_at IS NULL OR EXCLUDED.last_message_at >= threads.last_message_at)
          THEN CASE
            WHEN $8::jsonb IS NULL THEN COALESCE(threads.metadata, '{}'::jsonb) || $9::jsonb
            WHEN $9::jsonb IS NULL THEN COALESCE(threads.metadata, '{}'::jsonb) || jsonb_build_object('legacy', $8::jsonb)
            ELSE COALESCE(threads.metadata, '{}'::jsonb) || jsonb_build_object('legacy', $8::jsonb) || $9::jsonb
          END
          ELSE threads.metadata
        END,
        thread_status = CASE
          WHEN EXCLUDED.last_direction = 'INCOMING'
            AND threads.thread_status = 'CLOSED'
          THEN 'OPEN'
          ELSE threads.thread_status
        END,
        closed_at = CASE
          WHEN EXCLUDED.last_direction = 'INCOMING'
            AND threads.thread_status = 'CLOSED'
          THEN NULL
          ELSE threads.closed_at
        END,
        attention_mode = CASE
          WHEN EXCLUDED.last_direction = 'INCOMING'
            AND threads.thread_status = 'CLOSED'
          THEN EXCLUDED.attention_mode
          ELSE threads.attention_mode
        END,
        thread_stage = CASE
          WHEN EXCLUDED.last_direction = 'INCOMING'
            AND threads.thread_status = 'CLOSED'
          THEN 'inicio'
          ELSE threads.thread_stage
        END,
        updated_at = now()`,
      input.sessionId,
      input.actorExternalId,
      input.objectType,
      input.sourceChannel,
      input.lastMessageText,
      input.lastDirection,
      input.lastMessageAt,
      input.legacyMetadataJson,
      input.threadMetadataJson,
      input.attentionMode,
      input.fcaSessionId,
    );
  }

  async upsertWhatsappContact(input: {
    actorExternalId: string;
    pushName: string | null;
    phone: string | null;
    remoteJid: string | null;
    remoteJidAlt: string | null;
    tipoId: string | null;
    pnJid: string | null;
    lidJid: string | null;
    senderPn: string | null;
    senderKey: string | null;
    addressingMode: string | null;
    preferredBlockJid: string | null;
    adContextJson: string | null;
    client?: PrismaService | Prisma.TransactionClient;
  }): Promise<void> {
    const client = input.client ?? this.prisma;
    await client.$executeRawUnsafe(
      `INSERT INTO meta_inbox_contacts(
        actor_external_id, object_type, display_name, phone, metadata, updated_at
      )
      VALUES (
        $1::varchar, 'WHATSAPP', COALESCE(NULLIF($2::text,''), COALESCE($3::varchar, 'Nuevo')), $3::varchar,
        jsonb_build_object(
          'source', 'baileys_incoming',
          'transport', 'baileys',
          'wa', jsonb_build_object(
            'pushName', $2::text,
            'resolvedJid', $1::varchar,
            'remoteJid', $4::varchar,
            'remoteJidAlt', $5::varchar,
            'tipoId', $6::varchar,
            'pnJid', $7::varchar,
            'lidJid', $8::varchar,
            'senderPn', $9::varchar,
            'senderKey', $10::varchar,
            'addressingMode', $11::varchar,
            'preferredBlockJid', $12::varchar,
            'adContext', $13::jsonb
          )
        ),
        now()
      )
      ON CONFLICT (actor_external_id, object_type)
      DO UPDATE SET
        display_name = CASE
          WHEN NULLIF($2::text, '') IS NULL THEN meta_inbox_contacts.display_name
          WHEN meta_inbox_contacts.display_name IS NULL
            OR meta_inbox_contacts.display_name = ''
            OR meta_inbox_contacts.display_name = 'Nuevo'
            OR meta_inbox_contacts.display_name = meta_inbox_contacts.phone
            OR meta_inbox_contacts.display_name = meta_inbox_contacts.actor_external_id
          THEN $2::text
          ELSE meta_inbox_contacts.display_name
        END,
        phone = COALESCE(meta_inbox_contacts.phone, EXCLUDED.phone),
        metadata = COALESCE(meta_inbox_contacts.metadata, '{}'::jsonb) || EXCLUDED.metadata,
        updated_at = now()`,
      input.actorExternalId,
      input.pushName,
      input.phone,
      input.remoteJid,
      input.remoteJidAlt,
      input.tipoId,
      input.pnJid,
      input.lidJid,
      input.senderPn,
      input.senderKey,
      input.addressingMode,
      input.preferredBlockJid,
      input.adContextJson,
    );
  }

  findLatestThreadByActor(
    actorExternalId: string,
    objectType: string,
    sessionIdStartsWith?: string,
  ) {
    return this.prisma.threads.findFirst({
      where: {
        actor_external_id: actorExternalId,
        object_type: objectType,
        ...(sessionIdStartsWith
          ? { session_id: { startsWith: sessionIdStartsWith } }
          : {}),
      },
      orderBy: [
        { updated_at: 'desc' },
        { last_message_at: { sort: 'desc', nulls: 'last' } },
      ],
      select: { session_id: true, thread_status: true },
    });
  }

  findLatestMessageByActor(
    actorExternalId: string,
    objectType: string,
    sessionIdStartsWith?: string,
  ) {
    return this.prisma.thread_messages.findFirst({
      where: {
        actor_external_id: actorExternalId,
        object_type: objectType,
        ...(sessionIdStartsWith
          ? { session_id: { startsWith: sessionIdStartsWith } }
          : {}),
      },
      orderBy: { occurred_at: 'desc' },
      select: { session_id: true },
    });
  }

  findOutgoingMessageByMessageExternalId(messageExternalId: string) {
    return this.prisma.thread_messages.findFirst({
      where: {
        message_external_id: messageExternalId,
        direction: 'OUTGOING',
      },
      orderBy: { occurred_at: 'desc' },
      select: {
        session_id: true,
        external_event_id: true,
      },
    });
  }

  markAwaitingFirstIncomingDelegate(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ) {
    return client.threads.update({
      where: { session_id: sessionId },
      data: { awaiting_first_incoming_delegate: true, updated_at: new Date() },
    });
  }
}
