import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { UsuarioJWT } from '../../auth/interfaces/usuario.interface';
import { MessageSendRepository } from '../repositories/message-send.repository';
import {
  IWebsocketNotifierGateway,
  WEBSOCKET_NOTIFIER_GATEWAY,
} from '../../websocket-notifier/interfaces/websocket-notifier-gateway.interface';
import {
  IMessageGateway,
  MESSAGE_GATEWAY,
} from '../../baileys/interfaces/message-gateway.interface';
import { assertTrustedMediaUrl } from '../../media/media-security';
import {
  IThreadGateway,
  THREAD_GATEWAY,
  ThreadIdentity,
  ThreadRow,
  ThreadSelectorInput,
} from '../interfaces/thread-gateway.interface';
import { ThreadEventService } from './thread-event.service';
import {
  IMetaGraphApiGateway,
  META_GRAPH_GATEWAY,
  ThreadMessageMediaType,
} from '../interfaces/meta-graph-api-gateway.interface';
import { MediaSendService } from './media-send.service';
import { FcaSenderService } from '../../fca/fca-sender.service';
import { DEFAULT_FCA_SESSION_KEY } from '../../fca-config/fca-config.service';
import { OutgoingHumanSendLockService } from './outgoing-human-send-lock.service';

type ThreadMessageSenderType = 'HUMAN' | 'N8N' | 'SYSTEM';
type BaileysMessageType =
  'text' | 'image' | 'audio' | 'document' | 'video' | 'sticker';

@Injectable()
export class MessageSendService {
  private readonly logger = new Logger(MessageSendService.name);

  constructor(
    private readonly repo: MessageSendRepository,
    @Inject(WEBSOCKET_NOTIFIER_GATEWAY)
    private readonly websocketNotifier: IWebsocketNotifierGateway,
    @Inject(MESSAGE_GATEWAY) private readonly baileysSender: IMessageGateway,
    @Inject(THREAD_GATEWAY) private readonly thread: IThreadGateway,
    private readonly threadEvent: ThreadEventService,
    @Inject(META_GRAPH_GATEWAY)
    private readonly metaGraph: IMetaGraphApiGateway,
    private readonly mediaSend: MediaSendService,
    private readonly fcaSender: FcaSenderService,
    private readonly outgoingHumanSendLock: OutgoingHumanSendLockService,
  ) {}

  async sendText(
    sessionId: string,
    text: string,
    callerUser?: UsuarioJWT,
    idempotencyKey?: string,
  ): Promise<{
    ok: boolean;
    externalEventId: string;
    messageExternalId: string | null;
    occurredAt: string;
    inReplyToExternalEventId: string | null;
  }> {
    if (callerUser) await this.assertSendAllowed(sessionId, callerUser);
    return this.outgoingHumanSendLock.runExclusive(sessionId, () =>
      this.sendTextInternal(sessionId, text, 'HUMAN', idempotencyKey),
    );
  }

  async sendSystemText(input: ThreadSelectorInput & { text: string }): Promise<{
    ok: boolean;
    externalEventId: string;
    messageExternalId: string | null;
    occurredAt: string;
    inReplyToExternalEventId: string | null;
    thread: ThreadRow | null;
  }> {
    const sessionId = await this.thread.resolveSessionIdForAutomation(input);
    const result = await this.sendTextInternal(sessionId, input.text, 'SYSTEM');
    const threadRow = await this.thread.getThreadRow(sessionId);
    return { ...result, thread: threadRow };
  }

  async sendThreadMessage(
    input: ThreadSelectorInput & {
      senderType?: ThreadMessageSenderType;
      text?: string;
      mediaUrl?: string;
      mediaType?: ThreadMessageMediaType;
      caption?: string;
      fileName?: string;
      mimeType?: string;
      idempotencyKey?: string;
    },
    callerUser?: UsuarioJWT,
  ): Promise<Record<string, unknown>> {
    const sessionId = await this.thread.resolveSessionIdForAutomation(input);
    if (callerUser) await this.assertSendAllowed(sessionId, callerUser);
    const senderType = input.senderType || 'HUMAN';
    const text = input.text?.trim();
    const caption = input.caption?.trim();
    const mediaUrl = input.mediaUrl?.trim();
    const mediaType = input.mediaType;

    if (!mediaUrl) {
      if (!text)
        throw new BadRequestException('invalid_thread_message_payload');
      const result = await this.sendTextInternal(
        sessionId,
        text,
        senderType,
        input.idempotencyKey,
      );
      const threadRow = await this.thread.getThreadRow(sessionId);
      return { ...result, thread: threadRow };
    }

    if (!mediaType) throw new BadRequestException('media_type_required');

    const trustedMediaUrl = assertTrustedMediaUrl(mediaUrl);
    const result = await this.sendMediaByUrlInternal(
      sessionId,
      trustedMediaUrl,
      mediaType,
      senderType,
      input.idempotencyKey,
      {
        caption: caption || text || undefined,
        mimeType: input.mimeType,
        fileName: input.fileName,
      },
    );
    const threadRow = await this.thread.getThreadRow(sessionId);
    return { ...result, thread: threadRow };
  }

  async sendMedia(
    sessionId: string,
    file: Express.Multer.File,
    caption?: string,
    callerUser?: UsuarioJWT,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    if (callerUser) await this.assertSendAllowed(sessionId, callerUser);
    const prepared = await this.mediaSend.prepareMediaUpload(file, sessionId);
    return this.outgoingHumanSendLock.runExclusive(sessionId, () =>
      this.sendMediaByUrlInternal(
        sessionId,
        prepared.url,
        prepared.mediaType,
        'HUMAN',
        idempotencyKey,
        {
          mimeType: prepared.mimeType,
          fileName: prepared.fileName,
          caption,
        },
      ),
    );
  }

  async sendSticker(
    sessionId: string,
    stickerUrl: string,
    callerUser?: UsuarioJWT,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    if (callerUser) await this.assertSendAllowed(sessionId, callerUser);
    return this.sendMediaByUrlInternal(
      sessionId,
      stickerUrl,
      'sticker',
      'HUMAN',
      idempotencyKey,
    );
  }

  private async sendTextInternal(
    sessionId: string,
    text: string,
    senderType: ThreadMessageSenderType,
    idempotencyKey?: string,
  ): Promise<{
    ok: boolean;
    externalEventId: string;
    messageExternalId: string | null;
    occurredAt: string;
    inReplyToExternalEventId: string | null;
  }> {
    const threadIdentity = await this.thread.getThreadIdentity(sessionId);
    if (!threadIdentity)
      throw new NotFoundException(`session_not_found:${sessionId}`);

    if (this.isWhatsAppThread(threadIdentity.objectType)) {
      const inReplyToExternalEventId =
        await this.getLastIncomingExternalEventId(sessionId);
      return this.sendTextViaBaileys(
        sessionId,
        threadIdentity,
        text,
        senderType,
        inReplyToExternalEventId,
        idempotencyKey,
      );
    }

    if (
      this.isFcaThread(threadIdentity.objectType, threadIdentity.sourceChannel)
    ) {
      await this.assertFcaThreadDeliveryAllowed(sessionId);
      const inReplyToExternalEventId =
        await this.getLastIncomingExternalEventId(sessionId);
      return this.sendTextViaFca(
        sessionId,
        threadIdentity,
        text,
        senderType,
        inReplyToExternalEventId,
        idempotencyKey,
      );
    }

    const inReplyToExternalEventId =
      await this.assertMetaMessagingWindowAllowed(sessionId, threadIdentity);
    const externalEventId = this.buildOutgoingAttemptExternalEventId(
      'meta',
      idempotencyKey,
    );
    const occurredAt = new Date();
    const pendingContentJson = {
      senderType,
      messageType: 'text',
      sourceChannel: threadIdentity.sourceChannel,
      structuredPayload: null,
      dispatchStatus: 'PENDING',
    };

    const transport = await this.metaGraph.resolveSendTransport(
      threadIdentity.objectType,
      threadIdentity.sourceChannel,
    );
    const attempt = await this.createOutgoingAttempt({
      sessionId,
      externalEventId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'META',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: text,
      contentJson: pendingContentJson,
      inReplyToExternalEventId,
      occurredAt,
    });
    if (!attempt.created) {
      return this.buildOutgoingAttemptResult(attempt.attempt);
    }
    let response: Awaited<
      ReturnType<IMetaGraphApiGateway['postToGraphWithFallback']>
    >;
    try {
      response = await this.metaGraph.postToGraphWithFallback(
        threadIdentity,
        {
          recipient: { id: threadIdentity.actorExternalId },
          message: { text },
        },
        transport,
      );
    } catch (error) {
      await this.finalizeOutgoingAttemptFailedSafe({
        externalEventId,
        contentJson: {
          ...pendingContentJson,
          dispatchStatus: 'FAILED',
          dispatchError: this.sanitizeDispatchError(error),
        },
      });
      throw error;
    }

    const messageExternalId = response?.data?.message_id || null;
    const contentJson = {
      ...pendingContentJson,
      dispatchStatus: 'SENT',
      graphResponse: response.data,
    };

    await this.finalizeOutgoingAttemptSent({
      sessionId,
      externalEventId,
      messageExternalId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'META',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: text,
      contentJson,
      inReplyToExternalEventId,
      occurredAt,
      senderType,
      messageType: 'text',
    });

    return {
      ok: true,
      externalEventId,
      messageExternalId,
      occurredAt: occurredAt.toISOString(),
      inReplyToExternalEventId,
    };
  }

  private async sendMediaByUrlInternal(
    sessionId: string,
    mediaUrl: string,
    mediaType: ThreadMessageMediaType,
    senderType: ThreadMessageSenderType,
    idempotencyKey?: string,
    extra?: { mimeType?: string; fileName?: string; caption?: string },
  ): Promise<Record<string, unknown>> {
    const threadIdentity = await this.thread.getThreadIdentity(sessionId);
    if (!threadIdentity)
      throw new NotFoundException(`session_not_found:${sessionId}`);

    if (this.isWhatsAppThread(threadIdentity.objectType)) {
      const inReplyToExternalEventId =
        await this.getLastIncomingExternalEventId(sessionId);
      return this.sendMediaByUrlViaBaileys(
        sessionId,
        threadIdentity,
        mediaUrl,
        mediaType,
        senderType,
        inReplyToExternalEventId,
        idempotencyKey,
        extra,
      );
    }

    if (
      this.isFcaThread(threadIdentity.objectType, threadIdentity.sourceChannel)
    ) {
      await this.assertFcaThreadDeliveryAllowed(sessionId);
      const inReplyToExternalEventId =
        await this.getLastIncomingExternalEventId(sessionId);
      return this.sendMediaViaFca(
        sessionId,
        threadIdentity,
        mediaUrl,
        mediaType,
        senderType,
        inReplyToExternalEventId,
        idempotencyKey,
        extra,
      );
    }

    const inReplyToExternalEventId =
      await this.assertMetaMessagingWindowAllowed(sessionId, threadIdentity);
    if (extra?.caption) {
      throw new BadRequestException(
        `caption_not_supported_for_meta:${mediaType}. Meta Graph no permite enviar texto y adjunto en una sola burbuja para este canal.`,
      );
    }
    const externalEventId = this.buildOutgoingAttemptExternalEventId(
      'meta',
      idempotencyKey,
    );
    const occurredAt = new Date();
    const placeholderText = this.resolveMediaPlaceholder(mediaType);
    const pendingContentJson = {
      senderType,
      messageType: mediaType,
      sourceChannel: threadIdentity.sourceChannel,
      structuredPayload: null,
      mediaType,
      mediaUrl,
      mimeType: extra?.mimeType || null,
      fileName: extra?.fileName || null,
      caption: null,
      dispatchStatus: 'PENDING',
    };

    const transport = await this.metaGraph.resolveSendTransport(
      threadIdentity.objectType,
      threadIdentity.sourceChannel,
    );
    const graphAttachmentType = this.metaGraph.resolveGraphAttachmentType(
      mediaType,
      threadIdentity,
    );
    const attempt = await this.createOutgoingAttempt({
      sessionId,
      externalEventId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'META',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: placeholderText,
      contentJson: pendingContentJson,
      inReplyToExternalEventId,
      occurredAt,
    });
    if (!attempt.created) {
      return this.buildOutgoingAttemptResult(attempt.attempt, {
        mediaType,
        mediaUrl,
      });
    }
    let response: Awaited<
      ReturnType<IMetaGraphApiGateway['postToGraphWithFallback']>
    >;
    try {
      response = await this.metaGraph.postToGraphWithFallback(
        threadIdentity,
        {
          recipient: { id: threadIdentity.actorExternalId },
          message: {
            attachment: {
              type: graphAttachmentType,
              payload: { url: mediaUrl, is_reusable: true },
            },
          },
        },
        transport,
      );
    } catch (error) {
      await this.finalizeOutgoingAttemptFailedSafe({
        externalEventId,
        contentJson: {
          ...pendingContentJson,
          dispatchStatus: 'FAILED',
          dispatchError: this.sanitizeDispatchError(error),
        },
      });
      throw error;
    }

    const messageExternalId = response?.data?.message_id || null;
    const contentJson = {
      ...pendingContentJson,
      dispatchStatus: 'SENT',
      graphResponse: response.data,
    };

    await this.finalizeOutgoingAttemptSent({
      sessionId,
      externalEventId,
      messageExternalId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'META',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: placeholderText,
      contentJson,
      inReplyToExternalEventId,
      occurredAt,
      senderType,
      messageType: mediaType,
    });

    return {
      ok: true,
      externalEventId,
      messageExternalId,
      occurredAt: occurredAt.toISOString(),
      inReplyToExternalEventId,
      mediaType,
      mediaUrl,
    };
  }

  private async sendTextViaBaileys(
    sessionId: string,
    threadIdentity: ThreadIdentity,
    text: string,
    senderType: ThreadMessageSenderType,
    inReplyToExternalEventId: string | null,
    idempotencyKey?: string,
  ): Promise<{
    ok: boolean;
    externalEventId: string;
    messageExternalId: string | null;
    occurredAt: string;
    inReplyToExternalEventId: string | null;
    provider: string;
  }> {
    const externalEventId = this.buildOutgoingAttemptExternalEventId(
      'baileys',
      idempotencyKey,
    );
    const occurredAt = new Date();
    const pendingContentJson = {
      senderType,
      messageType: 'text',
      sourceChannel: threadIdentity.sourceChannel,
      structuredPayload: null,
      dispatchStatus: 'PENDING',
    };

    const attempt = await this.createOutgoingAttempt({
      sessionId,
      externalEventId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'BAILEYS',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: text,
      contentJson: pendingContentJson,
      inReplyToExternalEventId,
      occurredAt,
    });
    if (!attempt.created) {
      return {
        ...this.buildOutgoingAttemptResult(attempt.attempt),
        provider: 'BAILEYS',
      };
    }
    let response: Awaited<ReturnType<IMessageGateway['enviarMensajeWhatsApp']>>;
    try {
      response = await this.baileysSender.enviarMensajeWhatsApp(
        threadIdentity.actorExternalId,
        'text',
        text,
      );
    } catch (error) {
      await this.finalizeOutgoingAttemptFailedSafe({
        externalEventId,
        contentJson: {
          ...pendingContentJson,
          dispatchStatus: 'FAILED',
          dispatchError: this.sanitizeDispatchError(error),
        },
      });
      throw error;
    }
    const messageExternalId = this.extractBaileysMessageId(response);
    const contentJson = {
      ...pendingContentJson,
      dispatchStatus: 'SENT',
      baileysResponse: response || null,
    };

    await this.finalizeOutgoingAttemptSent({
      sessionId,
      externalEventId,
      messageExternalId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'BAILEYS',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: text,
      contentJson,
      inReplyToExternalEventId,
      occurredAt,
      senderType,
      messageType: 'text',
    });

    return {
      ok: true,
      externalEventId,
      messageExternalId,
      occurredAt: occurredAt.toISOString(),
      inReplyToExternalEventId,
      provider: 'BAILEYS',
    };
  }

  private async sendMediaByUrlViaBaileys(
    sessionId: string,
    threadIdentity: ThreadIdentity,
    mediaUrl: string,
    mediaType: ThreadMessageMediaType,
    senderType: ThreadMessageSenderType,
    inReplyToExternalEventId: string | null,
    idempotencyKey?: string,
    extra?: { mimeType?: string; fileName?: string; caption?: string },
  ): Promise<Record<string, unknown>> {
    const baileysType = this.resolveBaileysMessageType(mediaType);
    const caption = mediaType === 'audio' ? '' : extra?.caption || '';
    const occurredAt = new Date();
    const placeholderText = this.resolveMediaPlaceholder(mediaType);
    const externalEventId = this.buildOutgoingAttemptExternalEventId(
      'baileys',
      idempotencyKey,
    );
    const pendingContentJson = {
      senderType,
      messageType: mediaType,
      sourceChannel: threadIdentity.sourceChannel,
      structuredPayload: null,
      mediaType,
      mediaUrl,
      mimeType: extra?.mimeType || null,
      fileName: extra?.fileName || null,
      caption: caption || null,
      dispatchStatus: 'PENDING',
    };

    const attempt = await this.createOutgoingAttempt({
      sessionId,
      externalEventId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'BAILEYS',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: caption || placeholderText,
      contentJson: pendingContentJson,
      inReplyToExternalEventId,
      occurredAt,
    });
    if (!attempt.created) {
      return {
        ...this.buildOutgoingAttemptResult(attempt.attempt, {
          mediaType,
          mediaUrl,
        }),
        provider: 'BAILEYS',
      };
    }

    let response: Awaited<ReturnType<IMessageGateway['enviarMensajeWhatsApp']>>;
    try {
      response = await this.baileysSender.enviarMensajeWhatsApp(
        threadIdentity.actorExternalId,
        baileysType,
        caption,
        undefined,
        mediaUrl,
        { fileName: extra?.fileName, mimeType: extra?.mimeType },
      );
    } catch (error) {
      await this.finalizeOutgoingAttemptFailedSafe({
        externalEventId,
        contentJson: {
          ...pendingContentJson,
          dispatchStatus: 'FAILED',
          dispatchError: this.sanitizeDispatchError(error),
        },
      });
      throw error;
    }
    const messageExternalId = this.extractBaileysMessageId(response);
    const contentJson = {
      ...pendingContentJson,
      dispatchStatus: 'SENT',
      baileysResponse: response || null,
    };

    await this.finalizeOutgoingAttemptSent({
      sessionId,
      externalEventId,
      messageExternalId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'BAILEYS',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: caption || placeholderText,
      contentJson,
      inReplyToExternalEventId,
      occurredAt,
      senderType,
      messageType: mediaType,
    });

    return {
      ok: true,
      externalEventId,
      messageExternalId,
      occurredAt: occurredAt.toISOString(),
      inReplyToExternalEventId,
      mediaType,
      mediaUrl,
      provider: 'BAILEYS',
    };
  }

  private async createOutgoingAttempt(input: {
    sessionId: string;
    externalEventId: string;
    actorExternalId: string;
    provider: 'META' | 'BAILEYS' | 'FCA';
    objectType: string;
    sourceChannel: string | null;
    contentText: string;
    contentJson: Record<string, unknown>;
    inReplyToExternalEventId: string | null;
    occurredAt: Date;
  }): Promise<{
    created: boolean;
    attempt: {
      externalEventId: string;
      messageExternalId: string | null;
      status: string;
      occurredAt: Date;
      inReplyToExternalEventId: string | null;
      contentJson: Record<string, unknown> | null;
    };
  }> {
    const created = await this.repo.insertOutgoingThreadMessage({
      sessionId: input.sessionId,
      externalEventId: input.externalEventId,
      messageExternalId: null,
      actorExternalId: input.actorExternalId,
      provider: input.provider,
      objectType: input.objectType,
      sourceChannel: input.sourceChannel,
      contentText: input.contentText,
      contentJson: input.contentJson,
      inReplyToExternalEventId: input.inReplyToExternalEventId,
      status: 'pending',
      occurredAt: input.occurredAt,
    });
    if (created) {
      return {
        created: true,
        attempt: {
          externalEventId: input.externalEventId,
          messageExternalId: null,
          status: 'pending',
          occurredAt: input.occurredAt,
          inReplyToExternalEventId: input.inReplyToExternalEventId,
          contentJson: input.contentJson,
        },
      };
    }

    const existing = await this.repo.findOutgoingThreadMessage(
      input.externalEventId,
    );
    if (!existing) {
      throw new UnprocessableEntityException(
        `outgoing_attempt_not_found:${input.externalEventId}`,
      );
    }

    return {
      created: false,
      attempt: existing,
    };
  }

  private async finalizeOutgoingAttemptSent(input: {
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
    occurredAt: Date;
    senderType: ThreadMessageSenderType;
    messageType: string;
  }): Promise<void> {
    await this.repo.runInTransaction(async (tx) => {
      await this.repo.updateOutgoingThreadMessageDelivery(
        {
          externalEventId: input.externalEventId,
          messageExternalId: input.messageExternalId,
          contentJson: input.contentJson,
          status: 'sent',
        },
        tx,
      );

      await this.thread.upsertThreadRecord(
        {
          sessionId: input.sessionId,
          actorExternalId: input.actorExternalId,
          objectType: input.objectType,
          sourceChannel: input.sourceChannel,
          lastMessageText: input.contentText,
          lastDirection: 'OUTGOING',
          lastMessageAt: input.occurredAt,
        },
        tx,
      );

      const threadId = await this.repo.findThreadIdBySessionId(
        input.sessionId,
        tx,
      );
      await this.threadEvent.recordThreadEvent(
        {
          sessionId: input.sessionId,
          threadId,
          actorExternalId: input.actorExternalId,
          objectType: input.objectType,
          eventType: 'MESSAGE_OUTGOING',
          eventSource: input.senderType,
          externalEventId: input.externalEventId,
          messageExternalId: input.messageExternalId,
          direction: 'OUTGOING',
          provider: input.provider,
          sourceChannel: input.sourceChannel,
          metadata: {
            messageType: input.messageType,
            status: 'sent',
            inReplyToExternalEventId: input.inReplyToExternalEventId,
          },
          occurredAt: input.occurredAt,
          dedupeKey: `MESSAGE_OUTGOING:${input.externalEventId}`,
        },
        tx,
      );
    });

    await this.thread.invalidateThreadCache(input.sessionId);
    const snapshotForEvent = await this.thread.getThreadSnapshot(
      input.sessionId,
    );

    await this.websocketNotifier.notificarMetaInboxMessageNew({
      sessionId: input.sessionId,
      actorExternalId: input.actorExternalId,
      objectType: input.objectType,
      externalEventId: input.externalEventId,
      messageExternalId: input.messageExternalId,
      senderType: input.senderType,
      messageType: input.messageType,
      sourceChannel: input.sourceChannel,
      direction: 'OUTGOING',
      eventKind: 'message',
      contentText: input.contentText,
      contentJson: input.contentJson,
      status: 'sent',
      occurredAt: input.occurredAt.toISOString(),
      inReplyToExternalEventId: input.inReplyToExternalEventId,
    });

    if (snapshotForEvent)
      await this.thread.notifyThreadUpsert(snapshotForEvent);
  }

  private async finalizeOutgoingAttemptFailedSafe(input: {
    externalEventId: string;
    contentJson: Record<string, unknown>;
  }): Promise<void> {
    try {
      await this.repo.updateOutgoingThreadMessageDelivery({
        externalEventId: input.externalEventId,
        messageExternalId: null,
        contentJson: input.contentJson,
        status: 'failed',
      });
    } catch (error) {
      this.logger.error(
        `outgoing_attempt_finalize_failed externalEventId=${input.externalEventId} error=${this.sanitizeDispatchError(error)}`,
      );
    }
  }

  private async assertSendAllowed(
    sessionId: string,
    callerUser: UsuarioJWT,
  ): Promise<void> {
    const assignedUserId = await this.repo.findAssignedUserId(sessionId);
    if (
      assignedUserId !== null &&
      assignedUserId !== callerUser.id &&
      !callerUser.permisos.includes('supervision_threads')
    ) {
      throw new ForbiddenException('thread_claimed_by_other_agent');
    }
  }

  private async assertFcaThreadDeliveryAllowed(
    sessionId: string,
  ): Promise<void> {
    const threadRow = await this.thread.getThreadRow(sessionId);
    if (!threadRow) {
      throw new NotFoundException(`session_not_found:${sessionId}`);
    }

    const fcaMetadata = ((threadRow.metadata as Record<string, unknown> | null)
      ?.fca ?? null) as {
      remoteParticipantReachable?: boolean;
      channelCapability?: string | null;
    } | null;

    if (
      fcaMetadata?.remoteParticipantReachable === false ||
      fcaMetadata?.channelCapability === 'SELLER_ONLY'
    ) {
      throw new UnprocessableEntityException(
        `fca_remote_participant_left:${sessionId}`,
      );
    }
  }

  private async assertMetaMessagingWindowAllowed(
    sessionId: string,
    threadIdentity: ThreadIdentity,
  ): Promise<string> {
    const sourceChannel = String(
      threadIdentity.sourceChannel || '',
    ).toLowerCase();
    const isWindowedMetaChannel =
      sourceChannel === 'meta_page' || sourceChannel === 'instagram_dm';

    const lastIncoming = await this.repo.findLastIncomingContext(sessionId);
    if (!lastIncoming?.externalEventId) {
      throw new UnprocessableEntityException(
        `missing_conversation_context:${sessionId}`,
      );
    }

    if (!isWindowedMetaChannel) {
      return lastIncoming.externalEventId;
    }

    const elapsedMs = Date.now() - new Date(lastIncoming.occurredAt).getTime();
    const maxWindowMs = 24 * 60 * 60 * 1000;
    if (elapsedMs > maxWindowMs) {
      throw new UnprocessableEntityException(
        `meta_messaging_window_closed:${sessionId}`,
      );
    }

    return lastIncoming.externalEventId;
  }

  private async getLastIncomingExternalEventId(
    sessionId: string,
  ): Promise<string | null> {
    return this.repo.findLastIncomingExternalEventId(sessionId);
  }

  private extractBaileysMessageId(response: any): string | null {
    const candidates = [
      response?.messageId,
      response?.message_id,
      response?.id,
      response?.key?.id,
      response?.data?.messageId,
      response?.data?.message_id,
      response?.data?.key?.id,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim())
        return candidate.trim();
    }
    return null;
  }

  private buildOutgoingAttemptExternalEventId(
    provider: 'meta' | 'baileys' | 'fca',
    idempotencyKey?: string,
  ): string {
    const normalizedKey = idempotencyKey?.trim();
    if (normalizedKey) {
      return `${provider}:out:${normalizedKey}`;
    }
    return `${provider}:out:${randomUUID()}`;
  }

  private buildOutgoingAttemptResult(
    attempt: {
      externalEventId: string;
      messageExternalId: string | null;
      status: string;
      occurredAt: Date;
      inReplyToExternalEventId: string | null;
    },
    extra?: Record<string, unknown>,
  ): {
    ok: boolean;
    externalEventId: string;
    messageExternalId: string | null;
    occurredAt: string;
    inReplyToExternalEventId: string | null;
  } & Record<string, unknown> {
    return {
      ok: attempt.status === 'sent',
      externalEventId: attempt.externalEventId,
      messageExternalId: attempt.messageExternalId,
      occurredAt: attempt.occurredAt.toISOString(),
      inReplyToExternalEventId: attempt.inReplyToExternalEventId,
      ...(extra || {}),
    };
  }

  private sanitizeDispatchError(error: unknown): string {
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return String(error);
  }

  private isWhatsAppThread(objectType: string): boolean {
    return (objectType || '').toUpperCase() === 'WHATSAPP';
  }

  private isFcaThread(
    objectType: string,
    sourceChannel: string | null,
  ): boolean {
    return (objectType || '').toUpperCase() === 'FACEBOOK' && !sourceChannel;
  }

  private async resolveFcaThreadID(actorExternalId: string): Promise<string> {
    const threadId = await this.repo.findFcaThreadId(actorExternalId);
    return threadId || actorExternalId;
  }

  private async sendTextViaFca(
    sessionId: string,
    threadIdentity: ThreadIdentity,
    text: string,
    senderType: ThreadMessageSenderType,
    inReplyToExternalEventId: string | null,
    idempotencyKey?: string,
  ): Promise<{
    ok: boolean;
    externalEventId: string;
    messageExternalId: string | null;
    occurredAt: string;
    inReplyToExternalEventId: string | null;
    provider: string;
  }> {
    const messengerThreadID = await this.resolveFcaThreadID(
      threadIdentity.actorExternalId,
    );
    const occurredAt = new Date();
    const externalEventId = this.buildOutgoingAttemptExternalEventId(
      'fca',
      idempotencyKey,
    );
    const pendingContentJson = {
      senderType,
      messageType: 'text',
      sourceChannel: threadIdentity.sourceChannel,
      structuredPayload: null,
      dispatchStatus: 'PENDING',
    };

    const attempt = await this.createOutgoingAttempt({
      sessionId,
      externalEventId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'FCA',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText: text,
      contentJson: pendingContentJson,
      inReplyToExternalEventId,
      occurredAt,
    });
    if (!attempt.created) {
      return {
        ...this.buildOutgoingAttemptResult(attempt.attempt),
        provider: 'FCA',
      };
    }

    const fcaSessionKey =
      threadIdentity.fcaSessionId || DEFAULT_FCA_SESSION_KEY;
    void this.fcaSender
      .sendMessage(fcaSessionKey, messengerThreadID, text)
      .then(() =>
        this.finalizeOutgoingAttemptSent({
          sessionId,
          externalEventId,
          messageExternalId: null,
          actorExternalId: threadIdentity.actorExternalId,
          provider: 'FCA',
          objectType: threadIdentity.objectType,
          sourceChannel: threadIdentity.sourceChannel,
          contentText: text,
          contentJson: {
            ...pendingContentJson,
            dispatchStatus: 'SENT',
          },
          inReplyToExternalEventId,
          occurredAt,
          senderType,
          messageType: 'text',
        }),
      )
      .catch((err: unknown) => {
        void this.finalizeOutgoingAttemptFailedSafe({
          externalEventId,
          contentJson: {
            ...pendingContentJson,
            dispatchStatus: 'FAILED',
            dispatchError: this.sanitizeDispatchError(err),
          },
        });
        this.logger.error(
          `[FCA] Error al enviar mensaje a Facebook threadID=${messengerThreadID}: ${String(err)}`,
        );
      });

    return {
      ok: true,
      externalEventId,
      messageExternalId: null,
      occurredAt: occurredAt.toISOString(),
      inReplyToExternalEventId,
      provider: 'FCA',
    };
  }

  private async sendMediaViaFca(
    sessionId: string,
    threadIdentity: ThreadIdentity,
    mediaUrl: string,
    mediaType: ThreadMessageMediaType,
    senderType: ThreadMessageSenderType,
    inReplyToExternalEventId: string | null,
    idempotencyKey?: string,
    extra?: { caption?: string },
  ): Promise<Record<string, unknown>> {
    const messengerThreadID = await this.resolveFcaThreadID(
      threadIdentity.actorExternalId,
    );
    const occurredAt = new Date();
    const externalEventId = this.buildOutgoingAttemptExternalEventId(
      'fca',
      idempotencyKey,
    );
    const contentText =
      extra?.caption || this.resolveMediaPlaceholder(mediaType);
    const pendingContentJson = {
      senderType,
      messageType: mediaType,
      mediaType,
      mediaUrl,
      caption: extra?.caption || null,
      sourceChannel: threadIdentity.sourceChannel,
      structuredPayload: null,
      dispatchStatus: 'PENDING',
    };

    const attempt = await this.createOutgoingAttempt({
      sessionId,
      externalEventId,
      actorExternalId: threadIdentity.actorExternalId,
      provider: 'FCA',
      objectType: threadIdentity.objectType,
      sourceChannel: threadIdentity.sourceChannel,
      contentText,
      contentJson: pendingContentJson,
      inReplyToExternalEventId,
      occurredAt,
    });
    if (!attempt.created) {
      return this.buildOutgoingAttemptResult(attempt.attempt, {
        mediaType,
        mediaUrl,
        provider: 'FCA',
      });
    }

    const fcaSessionKey =
      threadIdentity.fcaSessionId || DEFAULT_FCA_SESSION_KEY;
    void this.fcaSender
      .sendAttachment(
        fcaSessionKey,
        messengerThreadID,
        mediaUrl,
        extra?.caption,
      )
      .then(() =>
        this.finalizeOutgoingAttemptSent({
          sessionId,
          externalEventId,
          messageExternalId: null,
          actorExternalId: threadIdentity.actorExternalId,
          provider: 'FCA',
          objectType: threadIdentity.objectType,
          sourceChannel: threadIdentity.sourceChannel,
          contentText,
          contentJson: {
            ...pendingContentJson,
            dispatchStatus: 'SENT',
          },
          inReplyToExternalEventId,
          occurredAt,
          senderType,
          messageType: mediaType,
        }),
      )
      .catch((err: unknown) => {
        void this.finalizeOutgoingAttemptFailedSafe({
          externalEventId,
          contentJson: {
            ...pendingContentJson,
            dispatchStatus: 'FAILED',
            dispatchError: this.sanitizeDispatchError(err),
          },
        });
        this.logger.error(
          `[FCA] Error al enviar adjunto a Facebook threadID=${messengerThreadID}: ${String(err)}`,
        );
      });

    return {
      ok: true,
      externalEventId,
      messageExternalId: null,
      occurredAt: occurredAt.toISOString(),
    };
  }

  private resolveMediaPlaceholder(mediaType: ThreadMessageMediaType): string {
    if (mediaType === 'audio') return '[audio]';
    if (mediaType === 'image') return '[imagen]';
    if (mediaType === 'video') return '[video]';
    if (mediaType === 'sticker') return '[sticker]';
    return '[documento]';
  }

  private resolveBaileysMessageType(
    mediaType: ThreadMessageMediaType,
  ): BaileysMessageType {
    return mediaType;
  }
}
