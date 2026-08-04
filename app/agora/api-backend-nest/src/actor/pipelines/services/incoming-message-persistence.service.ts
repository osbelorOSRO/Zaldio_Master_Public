import { createHash } from 'crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  IWebsocketNotifierGateway,
  WEBSOCKET_NOTIFIER_GATEWAY,
} from '../../../websocket-notifier/interfaces/websocket-notifier-gateway.interface';
import {
  IMetaInboxGateway,
  META_INBOX_GATEWAY,
} from '../../../meta-inbox/interfaces/meta-inbox-gateway.interface';
import { ConversationBootstrapService } from '../../bootstrap/conversation-bootstrap.service';
import { MessageNormalizerService } from './message-normalizer.service';
import { IncomingLeadRepository } from '../repositories/incoming-lead.repository';
import { IncomingMessagePersistenceRepository } from '../repositories/incoming-message-persistence.repository';
import { IncomingMessageEnvelope } from '../incoming-message-envelope';
import { IntegrationConfigService } from '../../../integration-config/integration-config.service';
import { resolveIntegrationType } from '../../../shared/resolve-integration-type';
import { PrismaService } from '../../../database/prisma/prisma.service';
import {
  FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY,
  IFcaMarketplaceImageSyncGateway,
} from '../interfaces/fca-marketplace-image-sync-gateway.interface';
import {
  IWhatsappAdImageSyncGateway,
  WHATSAPP_AD_IMAGE_SYNC_GATEWAY,
} from '../interfaces/whatsapp-ad-image-sync-gateway.interface';

type FcaThreadOperationalMetadata = {
  remoteParticipantReachable: boolean;
  channelCapability: 'BILATERAL' | 'SELLER_ONLY';
  remoteParticipantLeftAt: string | null;
  lastObservedEventAt: string;
  lastObservedEventText: string | null;
  lastObservedEventType: 'participant_left' | 'message_or_system';
};

@Injectable()
export class IncomingMessagePersistenceService {
  private readonly logger = new Logger(IncomingMessagePersistenceService.name);

  constructor(
    private readonly repo: IncomingMessagePersistenceRepository,
    @Inject(WEBSOCKET_NOTIFIER_GATEWAY)
    private readonly websocketNotifier: IWebsocketNotifierGateway,
    @Inject(META_INBOX_GATEWAY) private readonly metaInbox: IMetaInboxGateway,
    private readonly conversationBootstrap: ConversationBootstrapService,
    private readonly normalizer: MessageNormalizerService,
    private readonly leads: IncomingLeadRepository,
    private readonly integrationConfig: IntegrationConfigService,
    @Inject(FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY)
    private readonly marketplaceImageSyncGateway: IFcaMarketplaceImageSyncGateway,
    @Inject(WHATSAPP_AD_IMAGE_SYNC_GATEWAY)
    private readonly whatsappAdImageSyncGateway: IWhatsappAdImageSyncGateway,
  ) {}

  private isMetaInboxDebugEnabled(): boolean {
    return process.env.WS_META_INBOX_DEBUG === 'true';
  }

  private logMetaInboxDebug(
    event:
      | 'incoming:message-new:dispatch'
      | 'incoming:message-new:sent'
      | 'incoming:thread-upsert:dispatch'
      | 'incoming:thread-upsert:sent',
    payload: Record<string, unknown>,
  ): void {
    if (!this.isMetaInboxDebugEnabled()) return;
    this.logger.debug(
      `[DEBUG-metaInboxIncoming] ${event} ${JSON.stringify(payload)}`,
    );
  }

  async persistMessageSession(
    env: IncomingMessageEnvelope,
  ): Promise<{ inserted: boolean; primedFirstDelegate: boolean }> {
    const payload = env?.payload || {};
    const eventKind =
      String(env?.eventType || '').replace(/^messaging\./, '') || 'unknown';
    const direction = this.normalizer.resolveDirection(payload, eventKind);
    const sessionResolution = await this.resolveSessionIdForIncomingMessage(
      env,
      direction,
    );
    const sessionId = sessionResolution.sessionId;
    const media = this.normalizer.extractIncomingMedia(payload);
    const contentText = this.normalizer.resolveVisibleContentText(
      payload,
      eventKind,
      media,
    );
    const mediaCaption = this.normalizer.resolveIncomingMediaCaption(
      payload,
      media,
      contentText,
    );
    const sourceChannel = this.normalizer.resolveSourceChannel(
      payload,
      eventKind,
    );
    const threadMetadata = this.buildThreadMetadata(
      this.resolveThreadRoutingMetadata(payload),
      this.resolveThreadOperationalMetadata(env, direction, contentText),
    );
    const messageType = this.normalizer.resolveMessageType(eventKind, media);
    const senderType = this.normalizer.resolveSenderType(direction);
    const structuredPayload = this.normalizer.resolveStructuredPayload(
      payload,
      eventKind,
    );
    const isWhatsappIncoming =
      direction === 'INCOMING' &&
      String(env.objectType || '').toUpperCase() === 'WHATSAPP';
    const whatsappIdentity = isWhatsappIncoming
      ? this.normalizer.normalizeWhatsappIdentity(env, payload)
      : null;
    const adContext = isWhatsappIncoming
      ? this.normalizer.normalizeExternalAdContext(payload)
      : null;
    const contentJson = {
      ...(payload || {}),
      ...(whatsappIdentity || adContext
        ? {
            wa: {
              ...(payload?.wa || {}),
              ...(whatsappIdentity || {}),
              ...(adContext ? { adContext } : {}),
            },
            ...(adContext ? { adContext } : {}),
          }
        : {}),
      senderType,
      messageType,
      sourceChannel,
      structuredPayload,
      ...(media
        ? {
            mediaType: media.mediaType,
            mediaUrl: media.mediaUrl,
            caption: mediaCaption,
          }
        : {}),
    };

    const isFcaIncoming =
      String(env.provider || '').toUpperCase() === 'FCA' &&
      direction === 'INCOMING';
    const marketplace = (payload as Record<string, unknown>)?.[
      'marketplace'
    ] as Record<string, unknown> | undefined;
    const fcaMarketplaceSourceId =
      isFcaIncoming && marketplace
        ? marketplace.sourceId
          ? String(marketplace.sourceId)
          : marketplace.title
            ? `title_${createHash('sha256').update(String(marketplace.title).trim().toLowerCase()).digest('hex').slice(0, 24)}`
            : null
        : null;

    const intType = resolveIntegrationType(
      String(env.provider || 'META'),
      String(env.objectType || 'PAGE'),
    );
    const intConfig = await this.integrationConfig.getConfig(intType);
    // Fase B (2026-08-01, "salida de N8N"): sin rama N8N — la lógica de
    // delegación ya no depende de ese enum para nada. Corrige también el
    // caso borde de un hilo CREADO por un mensaje saliente (agente escribe
    // primero a un contacto nuevo, direction!=='INCOMING'): antes quedaba
    // hardcodeado a 'N8N' sin importar la config; ahora sigue la misma
    // regla que el resto (aunque en la práctica attention_mode solo se
    // reescribe en el UPSERT cuando last_direction=INCOMING y el hilo
    // estaba CLOSED — ver incoming-message-persistence.repository.ts —
    // así que este valor solo importa en el INSERT inicial de un hilo).
    const attentionMode = intConfig.simplifica_enabled ? 'SIMPLIFICA' : 'HUMAN';

    const marketplaceImageSync =
      isFcaIncoming && fcaMarketplaceSourceId && marketplace?.imageUrl
        ? {
            sourceId: fcaMarketplaceSourceId,
            imageUrl: String(marketplace.imageUrl),
          }
        : null;
    const whatsappAdImageSync =
      isWhatsappIncoming && adContext?.sourceId
        ? {
            sourceId: adContext.sourceId,
            originalImageUrl: adContext.originalImageUrl || null,
            thumbnailUrl: adContext.thumbnailUrl || null,
          }
        : null;

    const dbResult = await this.repo.runInTransaction(async (tx) => {
      if (isWhatsappIncoming) {
        await this.upsertWhatsappContactFromIncoming(env, contentJson, tx);
      }

      // raw: ON CONFLICT DO NOTHING + RETURNING — Prisma create no soporta RETURNING con skip de duplicados
      const insertedRows = await this.repo.insertThreadMessage({
        sessionId,
        externalEventId: env.externalEventId,
        messageExternalId: payload?.message?.mid || null,
        actorExternalId: env.actorExternalId,
        provider: env.provider || 'META',
        objectType: String(env.objectType || 'PAGE'),
        sourceChannel,
        eventKind,
        direction,
        contentText,
        contentJson,
        occurredAt: new Date(env.occurredAt),
        client: tx,
      });
      const inserted = insertedRows.length > 0;

      if (!inserted) {
        this.logger.warn(
          `FLOW[MESSAGE] duplicate session repairing db state externalEventId=${env.externalEventId}`,
        );
      }

      if (isWhatsappIncoming && adContext?.sourceId) {
        await this.leads.upsertWhatsappAdLead({
          sourceId: adContext.sourceId,
          sessionId,
          actorExternalId: env.actorExternalId,
          pnJid: whatsappIdentity?.pnJid || null,
          lidJid: whatsappIdentity?.lidJid || null,
          sourceUrl: adContext.sourceUrl || null,
          title: adContext.title || null,
          thumbnailUrl: adContext.thumbnailUrl || null,
          originalImageUrl: adContext.originalImageUrl || null,
          firstMessageText: contentText,
          metadata: {
            adContext,
            externalEventId: env.externalEventId,
            occurredAt: env.occurredAt,
          },
          client: tx,
        });
      }

      if (isFcaIncoming && marketplace) {
        if (fcaMarketplaceSourceId) {
          await this.leads.upsertFcaMarketplaceLead({
            sourceId: fcaMarketplaceSourceId,
            sessionId,
            actorExternalId: env.actorExternalId,
            sourceUrl: marketplace.itemUrl ? String(marketplace.itemUrl) : null,
            title: marketplace.title ? String(marketplace.title) : null,
            description: marketplace.description
              ? String(marketplace.description)
              : null,
            imageUrl: marketplace.imageUrl
              ? String(marketplace.imageUrl)
              : null,
            firstMessageText: contentText,
            metadata: {
              externalEventId: env.externalEventId,
              occurredAt: env.occurredAt,
              sourceImageUrl: marketplace.imageUrl
                ? String(marketplace.imageUrl)
                : null,
            },
            client: tx,
          });
        }
        if (marketplace.sourceId || marketplace.title) {
          await this.leads.setThreadMarketplaceMetadata(
            sessionId,
            {
              sourceId: marketplace.sourceId
                ? String(marketplace.sourceId)
                : null,
              itemUrl: marketplace.itemUrl ? String(marketplace.itemUrl) : null,
              title: marketplace.title ? String(marketplace.title) : null,
              description: marketplace.description
                ? String(marketplace.description)
                : null,
              imageUrl: marketplace.imageUrl
                ? String(marketplace.imageUrl)
                : null,
            },
            tx,
          );
        }
      }

      await this.upsertThreadRecord(
        {
          sessionId,
          actorExternalId: env.actorExternalId,
          objectType: String(env.objectType || 'PAGE'),
          sourceChannel,
          lastMessageText: contentText,
          lastDirection: direction,
          lastMessageAt: new Date(env.occurredAt),
          legacyMetadata: payload?.legacy || null,
          threadMetadata: inserted ? threadMetadata : null,
          attentionMode,
          fcaSessionId:
            String(env.provider || '').toUpperCase() === 'FCA'
              ? (env.sessionKey ?? null)
              : null,
        },
        tx,
      );

      await this.metaInbox.recordThreadEvent(
        {
          sessionId,
          actorExternalId: env.actorExternalId,
          objectType: String(env.objectType || 'PAGE'),
          eventType:
            direction === 'OUTGOING' ? 'MESSAGE_OUTGOING' : 'MESSAGE_INCOMING',
          eventSource: env.provider || 'META',
          externalEventId: env.externalEventId,
          messageExternalId: payload?.message?.mid || null,
          direction,
          provider: env.provider || 'META',
          sourceChannel,
          metadata: { eventKind, messageType, senderType, status: 'received' },
          occurredAt: new Date(env.occurredAt),
          dedupeKey: `${direction === 'OUTGOING' ? 'MESSAGE_OUTGOING' : 'MESSAGE_INCOMING'}:${env.externalEventId}`,
        },
        tx,
      );

      const shouldPrimeFirstDelegate =
        direction === 'INCOMING' &&
        sessionResolution.primeFirstIncomingDelegate;
      if (shouldPrimeFirstDelegate) {
        await this.repo.markAwaitingFirstIncomingDelegate(sessionId, tx);
      }

      return {
        inserted,
        primedFirstDelegate: shouldPrimeFirstDelegate,
      };
    });

    if (whatsappAdImageSync) {
      await this.whatsappAdImageSyncGateway.syncImages(whatsappAdImageSync);
    }

    if (!dbResult.inserted) {
      return { inserted: false, primedFirstDelegate: false };
    }

    const messageNewPayload = {
      sessionId,
      actorExternalId: env.actorExternalId,
      objectType: String(env.objectType || 'PAGE'),
      externalEventId: env.externalEventId,
      messageExternalId: payload?.message?.mid || null,
      senderType,
      messageType,
      sourceChannel,
      direction,
      eventKind,
      contentText,
      contentJson,
      status: 'received',
      occurredAt: env.occurredAt,
    };

    this.logMetaInboxDebug('incoming:message-new:dispatch', {
      sessionId: messageNewPayload.sessionId,
      externalEventId: messageNewPayload.externalEventId,
      messageExternalId: messageNewPayload.messageExternalId,
      direction: messageNewPayload.direction,
      occurredAt: messageNewPayload.occurredAt,
    });

    await this.websocketNotifier.notificarMetaInboxMessageNew(
      messageNewPayload,
    );

    this.logMetaInboxDebug('incoming:message-new:sent', {
      sessionId: messageNewPayload.sessionId,
      externalEventId: messageNewPayload.externalEventId,
      messageExternalId: messageNewPayload.messageExternalId,
      direction: messageNewPayload.direction,
      occurredAt: messageNewPayload.occurredAt,
    });

    const threadUpsertPayload = {
      sessionId,
      actorExternalId: env.actorExternalId,
      objectType: String(env.objectType || 'PAGE'),
      sourceChannel,
      lastMessageText: contentText,
      lastDirection: direction,
      lastMessageAt: env.occurredAt,
    };

    this.logMetaInboxDebug('incoming:thread-upsert:dispatch', {
      sessionId: threadUpsertPayload.sessionId,
      externalEventId: env.externalEventId,
      lastMessageAt: threadUpsertPayload.lastMessageAt,
      lastDirection: threadUpsertPayload.lastDirection,
    });

    await this.websocketNotifier.notificarMetaInboxThreadUpsert(
      threadUpsertPayload,
    );

    this.logMetaInboxDebug('incoming:thread-upsert:sent', {
      sessionId: threadUpsertPayload.sessionId,
      externalEventId: env.externalEventId,
      lastMessageAt: threadUpsertPayload.lastMessageAt,
      lastDirection: threadUpsertPayload.lastDirection,
    });

    if (direction === 'INCOMING') {
      await this.websocketNotifier.notificarGlobito({
        actorExternalId: env.actorExternalId,
        contenido: contentText || undefined,
        fecha_envio: env.occurredAt,
        phone:
          this.normalizer.extractWhatsappPhone(env.actorExternalId) ||
          undefined,
      });
    }

    if (dbResult.primedFirstDelegate) {
      await this.sendBootstrapGreeting(sessionId, env);
    }

    if (marketplaceImageSync) {
      await this.marketplaceImageSyncGateway.syncImage(
        marketplaceImageSync.sourceId,
        marketplaceImageSync.imageUrl,
      );
    }

    return dbResult;
  }

  async handlePageEcho(env: IncomingMessageEnvelope): Promise<void> {
    const payload = env?.payload || {};
    const recipientId = String(
      payload?.recipientId || payload?.recipient?.id || '',
    ).trim();
    const objectType = String(env.objectType || 'PAGE');

    if (!recipientId) {
      this.logger.log(
        `FLOW[MESSAGE] page_echo skip no_recipient externalEventId=${env.externalEventId}`,
      );
      return;
    }

    const providerMessageId = String(payload?.message?.mid || '').trim();
    if (providerMessageId) {
      const existingOutgoing =
        await this.repo.findOutgoingMessageByMessageExternalId(
          providerMessageId,
        );
      if (existingOutgoing?.session_id) {
        this.logger.log(
          `FLOW[MESSAGE] page_echo duplicate message_external_id=${providerMessageId} sessionId=${existingOutgoing.session_id} externalEventId=${existingOutgoing.external_event_id}`,
        );
        return;
      }
    }

    const threadRow = await this.repo.findLatestThreadByActor(
      recipientId,
      objectType,
    );

    const sessionId = threadRow?.session_id;
    if (!sessionId) {
      this.logger.log(
        `FLOW[MESSAGE] page_echo skip no_thread recipient=${recipientId} externalEventId=${env.externalEventId}`,
      );
      return;
    }

    const eventKind = 'message_echo';
    const direction = 'OUTGOING' as const;
    const media = this.normalizer.extractIncomingMedia(payload);
    const contentText = this.normalizer.resolveVisibleContentText(
      payload,
      eventKind,
      media,
    );
    const mediaCaption = this.normalizer.resolveIncomingMediaCaption(
      payload,
      media,
      contentText,
    );
    const sourceChannel = this.normalizer.resolveSourceChannel(
      payload,
      eventKind,
    );
    const messageType = this.normalizer.resolveMessageType(eventKind, media);
    const senderType = 'META_PAGE';
    const structuredPayload = this.normalizer.resolveStructuredPayload(
      payload,
      eventKind,
    );
    const contentJson = {
      ...(payload || {}),
      senderType,
      messageType,
      sourceChannel,
      structuredPayload,
      ...(media
        ? {
            mediaType: media.mediaType,
            mediaUrl: media.mediaUrl,
            caption: mediaCaption,
          }
        : {}),
      _sourceApp:
        payload?.message?.appId || payload?.message?.app_id || 'external',
    };

    const inserted = await this.repo.runInTransaction(async (tx) => {
      const insertedRows = await this.repo.insertThreadMessage({
        sessionId,
        externalEventId: env.externalEventId,
        messageExternalId: payload?.message?.mid || null,
        actorExternalId: recipientId,
        provider: env.provider || 'META',
        objectType,
        sourceChannel,
        eventKind,
        direction,
        contentText,
        contentJson,
        occurredAt: new Date(env.occurredAt),
        client: tx,
      });
      const wasInserted = insertedRows.length > 0;

      if (!wasInserted) {
        this.logger.log(
          `FLOW[MESSAGE] page_echo duplicate repairing db state externalEventId=${env.externalEventId}`,
        );
      }

      await this.upsertThreadRecord(
        {
          sessionId,
          actorExternalId: recipientId,
          objectType,
          sourceChannel,
          lastMessageText: contentText,
          lastDirection: direction,
          lastMessageAt: new Date(env.occurredAt),
        },
        tx,
      );

      await this.metaInbox.recordThreadEvent(
        {
          sessionId,
          actorExternalId: recipientId,
          objectType,
          eventType: 'MESSAGE_OUTGOING',
          eventSource: env.provider || 'META',
          externalEventId: env.externalEventId,
          messageExternalId: payload?.message?.mid || null,
          direction,
          provider: env.provider || 'META',
          sourceChannel,
          metadata: {
            eventKind,
            messageType,
            senderType,
            status: 'received',
            externalEcho: true,
          },
          occurredAt: new Date(env.occurredAt),
          dedupeKey: `MESSAGE_OUTGOING:${env.externalEventId}`,
        },
        tx,
      );

      return wasInserted;
    });

    if (!inserted) return;

    this.logger.log(
      `FLOW[MESSAGE] page_echo persisted recipient=${recipientId} sessionId=${sessionId} externalEventId=${env.externalEventId}`,
    );

    const pageEchoMessageNewPayload = {
      sessionId,
      actorExternalId: recipientId,
      objectType,
      externalEventId: env.externalEventId,
      messageExternalId: payload?.message?.mid || null,
      senderType,
      messageType,
      sourceChannel,
      direction,
      eventKind,
      contentText,
      contentJson,
      status: 'received',
      occurredAt: env.occurredAt,
    };

    this.logMetaInboxDebug('incoming:message-new:dispatch', {
      sessionId: pageEchoMessageNewPayload.sessionId,
      externalEventId: pageEchoMessageNewPayload.externalEventId,
      messageExternalId: pageEchoMessageNewPayload.messageExternalId,
      direction: pageEchoMessageNewPayload.direction,
      occurredAt: pageEchoMessageNewPayload.occurredAt,
    });

    await this.websocketNotifier.notificarMetaInboxMessageNew(
      pageEchoMessageNewPayload,
    );

    this.logMetaInboxDebug('incoming:message-new:sent', {
      sessionId: pageEchoMessageNewPayload.sessionId,
      externalEventId: pageEchoMessageNewPayload.externalEventId,
      messageExternalId: pageEchoMessageNewPayload.messageExternalId,
      direction: pageEchoMessageNewPayload.direction,
      occurredAt: pageEchoMessageNewPayload.occurredAt,
    });

    const pageEchoThreadUpsertPayload = {
      sessionId,
      actorExternalId: recipientId,
      objectType,
      sourceChannel,
      lastMessageText: contentText,
      lastDirection: direction,
      lastMessageAt: env.occurredAt,
    };

    this.logMetaInboxDebug('incoming:thread-upsert:dispatch', {
      sessionId: pageEchoThreadUpsertPayload.sessionId,
      externalEventId: env.externalEventId,
      lastMessageAt: pageEchoThreadUpsertPayload.lastMessageAt,
      lastDirection: pageEchoThreadUpsertPayload.lastDirection,
    });

    await this.websocketNotifier.notificarMetaInboxThreadUpsert(
      pageEchoThreadUpsertPayload,
    );

    this.logMetaInboxDebug('incoming:thread-upsert:sent', {
      sessionId: pageEchoThreadUpsertPayload.sessionId,
      externalEventId: env.externalEventId,
      lastMessageAt: pageEchoThreadUpsertPayload.lastMessageAt,
      lastDirection: pageEchoThreadUpsertPayload.lastDirection,
    });
  }

  private async upsertThreadRecord(
    input: {
      sessionId: string;
      actorExternalId: string;
      objectType: string;
      sourceChannel: string | null;
      lastMessageText: string | null;
      lastDirection: 'INCOMING' | 'OUTGOING' | 'SYSTEM';
      lastMessageAt: Date;
      legacyMetadata?: Record<string, unknown>;
      threadMetadata?: Record<string, unknown> | null;
      attentionMode?: string;
      fcaSessionId?: string | null;
    },
    client?: PrismaService | Prisma.TransactionClient,
  ): Promise<void> {
    await this.repo.upsertThreadRecord({
      sessionId: input.sessionId,
      actorExternalId: input.actorExternalId,
      objectType: input.objectType,
      sourceChannel: input.sourceChannel,
      lastMessageText: input.lastMessageText,
      lastDirection: input.lastDirection,
      lastMessageAt: input.lastMessageAt,
      legacyMetadataJson: input.legacyMetadata
        ? JSON.stringify(input.legacyMetadata)
        : null,
      threadMetadataJson: input.threadMetadata
        ? JSON.stringify(input.threadMetadata)
        : null,
      // 'HUMAN' es el default seguro cuando el llamador no decidió un modo
      // (ej. el eco de un mensaje ya enviado por otro canal) — nunca se
      // asume SIMPLIFICA sin que el llamador lo haya resuelto explícito.
      attentionMode: input.attentionMode ?? 'HUMAN',
      fcaSessionId: input.fcaSessionId ?? null,
      client,
    });
  }

  private buildThreadMetadata(
    routingMetadata: Record<string, unknown> | null,
    operationalMetadata: Record<string, unknown> | null,
  ): Record<string, unknown> | null {
    if (!routingMetadata && !operationalMetadata) return null;
    return {
      ...(routingMetadata ?? {}),
      ...(operationalMetadata ?? {}),
    };
  }

  private resolveThreadRoutingMetadata(
    payload: Record<string, any>,
  ): Record<string, unknown> | null {
    const recipientRawId =
      typeof payload?.wa?.recipientRawId === 'string'
        ? payload.wa.recipientRawId.trim()
        : '';
    const recipientPhone =
      typeof payload?.wa?.recipientPhone === 'string'
        ? payload.wa.recipientPhone.trim()
        : '';

    if (!recipientRawId && !recipientPhone) return null;

    return {
      wa: {
        ...(recipientRawId ? { recipientRawId } : {}),
        ...(recipientPhone ? { recipientPhone } : {}),
      },
    };
  }

  private resolveThreadOperationalMetadata(
    env: IncomingMessageEnvelope,
    direction: 'INCOMING' | 'OUTGOING' | 'SYSTEM',
    contentText: string | null,
  ): Record<string, unknown> | null {
    if (
      String(env.provider || '').toUpperCase() !== 'FCA' ||
      String(env.objectType || '').toUpperCase() !== 'FACEBOOK' ||
      direction !== 'INCOMING'
    ) {
      return null;
    }

    const normalizedText = this.normalizeFcaEventText(contentText);
    const participantLeft = normalizedText.includes('abandono el grupo');
    const metadata: FcaThreadOperationalMetadata = {
      remoteParticipantReachable: !participantLeft,
      channelCapability: participantLeft ? 'SELLER_ONLY' : 'BILATERAL',
      remoteParticipantLeftAt: participantLeft ? env.occurredAt : null,
      lastObservedEventAt: env.occurredAt,
      lastObservedEventText: contentText,
      lastObservedEventType: participantLeft
        ? 'participant_left'
        : 'message_or_system',
    };

    return { fca: metadata };
  }

  private normalizeFcaEventText(value: string | null): string {
    return String(value || '')
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .trim();
  }

  private buildReopenedIncomingSessionId(
    baseSessionId: string,
    env: IncomingMessageEnvelope,
  ): string {
    const payload = (env.payload as Record<string, unknown>) || {};
    const message = (payload['message'] as Record<string, unknown>) || {};
    const stableSource =
      String(env.externalEventId || '').trim() ||
      String(message['mid'] || '').trim() ||
      `${env.provider}:${env.objectType}:${env.actorExternalId}:${env.occurredAt}`;
    const stableSuffix = createHash('sha256')
      .update(stableSource)
      .digest('hex')
      .slice(0, 24);

    return `${baseSessionId}:${stableSuffix}`.slice(0, 255);
  }

  private async upsertWhatsappContactFromIncoming(
    env: IncomingMessageEnvelope,
    payload: Record<string, any>,
    client?: PrismaService | Prisma.TransactionClient,
  ): Promise<void> {
    const identity = this.normalizer.normalizeWhatsappIdentity(env, payload);
    const adContext = this.normalizer.normalizeExternalAdContext(payload);
    const actorExternalId = String(
      identity.pnJid ||
        payload?.wa?.resolvedJid ||
        identity.lidJid ||
        env.actorExternalId ||
        '',
    ).trim();
    if (!actorExternalId) return;

    const pushName = this.normalizer.cleanContactDisplayName(
      payload?.wa?.pushName ||
        payload?.rawEvent?.messages?.[0]?.pushName ||
        payload?.pushName,
    );
    const phone =
      this.normalizer.extractWhatsappPhone(actorExternalId) ||
      this.normalizer.extractWhatsappPhone(identity.pnJid) ||
      this.normalizer.extractWhatsappPhone(payload?.wa?.remoteJidAlt) ||
      this.normalizer.extractWhatsappPhone(env.actorExternalId);

    await this.repo.upsertWhatsappContact({
      actorExternalId,
      pushName,
      phone,
      remoteJid: payload?.wa?.remoteJid ? String(payload.wa.remoteJid) : null,
      remoteJidAlt: payload?.wa?.remoteJidAlt
        ? String(payload.wa.remoteJidAlt)
        : null,
      tipoId: payload?.wa?.tipoId ? String(payload.wa.tipoId) : null,
      pnJid: identity.pnJid,
      lidJid: identity.lidJid,
      senderPn: payload?.wa?.senderPn ? String(payload.wa.senderPn) : null,
      senderKey: payload?.wa?.senderKey ? String(payload.wa.senderKey) : null,
      addressingMode: payload?.wa?.addressingMode
        ? String(payload.wa.addressingMode)
        : null,
      preferredBlockJid: identity.preferredBlockJid,
      adContextJson: adContext ? JSON.stringify(adContext) : null,
      client,
    });
  }

  private async resolveSessionIdForIncomingMessage(
    env: IncomingMessageEnvelope,
    direction: 'INCOMING' | 'OUTGOING' | 'SYSTEM',
  ): Promise<{ sessionId: string; primeFirstIncomingDelegate: boolean }> {
    const provider = String(env.provider || 'META');
    const objectType = String(env.objectType || 'PAGE');
    const actorExternalId = String(env.actorExternalId);

    // Para FCA cada thread de Facebook (Marketplace) es una conversación independiente.
    // Incluir el threadID en el baseSessionId garantiza que cada hilo de Facebook
    // tenga su propio session limpio, igual que los threads de Meta Webhook y Baileys.
    const isFca = provider === 'FCA';
    const fcaThreadId = isFca
      ? String((env.payload as Record<string, unknown>)?.threadID || '')
      : '';
    const baseSessionId = fcaThreadId
      ? `${provider}:${objectType}:${actorExternalId}:${fcaThreadId}`
      : `${provider}:${objectType}:${actorExternalId}`;

    const sessionIdStartsWith = fcaThreadId ? baseSessionId : undefined;

    const latestThread = await this.repo.findLatestThreadByActor(
      actorExternalId,
      objectType,
      sessionIdStartsWith,
    );

    if (!latestThread?.session_id) {
      const existingMessage = await this.repo.findLatestMessageByActor(
        actorExternalId,
        objectType,
        sessionIdStartsWith,
      );

      const resolvedSessionId = existingMessage?.session_id || baseSessionId;
      const isNewActorThread =
        direction === 'INCOMING' && !existingMessage?.session_id;
      return {
        sessionId: resolvedSessionId,
        primeFirstIncomingDelegate: isNewActorThread,
      };
    }

    if (
      direction === 'INCOMING' &&
      String(latestThread.thread_status || '') === 'CLOSED'
    ) {
      return {
        sessionId: this.buildReopenedIncomingSessionId(baseSessionId, env),
        primeFirstIncomingDelegate: true,
      };
    }

    return {
      sessionId: latestThread.session_id,
      primeFirstIncomingDelegate: false,
    };
  }

  private async sendBootstrapGreeting(
    sessionId: string,
    env: IncomingMessageEnvelope,
  ): Promise<void> {
    const decision = await this.conversationBootstrap.decideForFirstIncoming({
      provider: String(env?.provider || 'META'),
      objectType: String(env?.objectType || 'PAGE'),
    });

    if (!decision.shouldWelcome || !decision.welcomeText) {
      this.logger.log(
        `FLOW[MESSAGE] bootstrap greeting skipped sessionId=${sessionId} reason=${decision.reason}`,
      );
      return;
    }

    try {
      await this.metaInbox.sendSystemText({
        sessionId,
        text: decision.welcomeText,
      });
      this.logger.log(
        `FLOW[MESSAGE] bootstrap greeting sent sessionId=${sessionId}`,
      );
    } catch (error) {
      this.logger.error(
        `FLOW[MESSAGE] bootstrap greeting failed sessionId=${sessionId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }
}
