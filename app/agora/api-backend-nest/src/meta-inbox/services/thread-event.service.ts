import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ThreadEventRepository } from '../repositories/thread-event.repository';

export type ThreadEventInput = {
  sessionId: string;
  threadId?: string | null;
  actorExternalId: string;
  objectType: string;
  eventType: string;
  eventSource?: string | null;
  fromValue?: string | null;
  toValue?: string | null;
  userId?: string | null;
  username?: string | null;
  externalEventId?: string | null;
  messageExternalId?: string | null;
  direction?: string | null;
  provider?: string | null;
  sourceChannel?: string | null;
  metadata?: unknown;
  occurredAt?: Date;
  dedupeKey?: string | null;
};

export type MessageRow = {
  externalEventId: string;
  messageExternalId: string | null;
  sessionId: string;
  actorExternalId: string;
  objectType: string;
  eventKind: string;
  direction: string;
  contentText: string | null;
  contentJson: unknown;
  status: string;
  occurredAt: Date;
};

@Injectable()
export class ThreadEventService {
  constructor(private readonly repo: ThreadEventRepository) {}

  async recordThreadEvent(
    input: ThreadEventInput,
    client?: PrismaService | Prisma.TransactionClient,
  ): Promise<void> {
    const eventSource = String(input.eventSource || 'SYSTEM').toUpperCase();
    const occurredAt = input.occurredAt || new Date();
    const dedupeKey =
      input.dedupeKey ??
      (input.externalEventId
        ? `${input.eventType}:${input.externalEventId}`
        : null);

    await this.repo.insertThreadEvent(
      {
        sessionId: input.sessionId,
        threadId: input.threadId ?? null,
        actorExternalId: input.actorExternalId,
        objectType: input.objectType,
        eventType: input.eventType,
        eventSource,
        fromValue: input.fromValue ?? null,
        toValue: input.toValue ?? null,
        userId: input.userId ?? null,
        username: input.username ?? null,
        externalEventId: input.externalEventId ?? null,
        messageExternalId: input.messageExternalId ?? null,
        direction: input.direction ?? null,
        provider: input.provider ?? null,
        sourceChannel: input.sourceChannel ?? null,
        metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
        occurredAt,
        dedupeKey,
      },
      client,
    );
  }

  async listMessages(sessionId: string, includeSystem = false) {
    const rows = await this.repo.listMessages(sessionId, includeSystem);

    return rows.map((row) => ({
      ...row,
      contentJson: this.normalizeLegacyMessageContentJson(row.contentJson),
    }));
  }

  private normalizeLegacyMessageContentJson(contentJson: unknown): unknown {
    if (
      !contentJson ||
      typeof contentJson !== 'object' ||
      Array.isArray(contentJson)
    ) {
      return contentJson;
    }

    const cloned = { ...(contentJson as Record<string, unknown>) };
    const currentMediaType = String(cloned['mediaType'] || '').toLowerCase();
    const currentMediaUrl = cloned['mediaUrl']
      ? String(cloned['mediaUrl'])
      : '';
    if (
      currentMediaUrl &&
      (currentMediaType === 'audio' || currentMediaType === 'image')
    ) {
      return cloned;
    }

    const message =
      cloned['message'] && typeof cloned['message'] === 'object'
        ? (cloned['message'] as Record<string, unknown>)
        : null;
    const attachments = Array.isArray(message?.['attachments'])
      ? (message!['attachments'] as unknown[])
      : [];
    const first = attachments[0] as Record<string, unknown> | undefined;
    const attachmentType = String(first?.['type'] || '').toLowerCase();
    const attachmentUrl = (first?.['payload'] as Record<string, unknown>)?.[
      'url'
    ]
      ? String((first!['payload'] as Record<string, unknown>)['url'])
      : '';
    if (
      attachmentUrl &&
      (attachmentType === 'audio' || attachmentType === 'image')
    ) {
      return { ...cloned, mediaType: attachmentType, mediaUrl: attachmentUrl };
    }

    const topLevelType = String(cloned['type'] || '').toLowerCase();
    const topLevelUrl = cloned['url']
      ? String(cloned['url'])
      : cloned['mediaUrl']
        ? String(cloned['mediaUrl'])
        : '';
    if (topLevelUrl && (topLevelType === 'audio' || topLevelType === 'image')) {
      return { ...cloned, mediaType: topLevelType, mediaUrl: topLevelUrl };
    }

    const graphAttachment =
      cloned['attachment'] && typeof cloned['attachment'] === 'object'
        ? (cloned['attachment'] as Record<string, unknown>)
        : null;
    const graphType = String(graphAttachment?.['type'] || '').toLowerCase();
    const graphUrl = (
      graphAttachment?.['payload'] as Record<string, unknown>
    )?.['url']
      ? String((graphAttachment!['payload'] as Record<string, unknown>)['url'])
      : '';
    if (graphUrl && (graphType === 'audio' || graphType === 'image')) {
      return { ...cloned, mediaType: graphType, mediaUrl: graphUrl };
    }

    return cloned;
  }
}
