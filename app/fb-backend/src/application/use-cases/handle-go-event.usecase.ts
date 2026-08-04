import { postIncomingEvent } from '../../infrastructure/backend-api.client';
import type { FcaGoIncomingEvent, FcaIngressEnvelope } from '@agora/contracts/fb';
import { logger } from '../../logger';

export class HandleGoEventUseCase {
  async execute(event: FcaGoIncomingEvent): Promise<void> {
    if (!event.threadID || !event.senderID) return;
    if (!event.message && !event.listingTitle) return;

    const now = new Date().toISOString();
    const occurredAt = event.timestamp
      ? new Date(event.timestamp).toISOString()
      : now;

    const envelope: FcaIngressEnvelope = {
      externalEventId: `go-${event.senderID}-${event.timestamp}`,
      actorExternalId: event.senderID,
      provider: 'FCA',
      objectType: 'FACEBOOK',
      pipeline: 'MESSAGES',
      eventType: 'messaging.message',
      occurredAt,
      receivedAt: now,
      sessionKey: event.sessionKey || undefined,
      payload: {
        platform: 'facebook_personal',
        eventKind: 'message',
        senderId: event.senderID,
        threadID: event.threadID,
        timestamp: event.timestamp,
        isMarketplace: event.isMarketplace,
        message: {
          mid: `go-${event.senderID}-${event.timestamp}`,
          text: event.message,
          isEcho: false,
          hasAttachments: false,
          attachmentTypes: [],
          attachmentUrls: [],
          attachments: [],
        },
        ...(event.isMarketplace
          ? {
              marketplace: {
                sourceId: event.listingID ?? null,
                itemUrl: event.listingUrl ?? null,
                title: event.listingTitle ?? null,
                subtitle: event.listingSubtitle ?? null,
                description: event.listingDescription ?? null,
                imageUrl: event.listingImageUrl ?? null,
              },
            }
          : {}),
      },
    };

    await postIncomingEvent(envelope);
    logger.info('Evento Go transport reenviado a backend', {
      senderId: event.senderID,
      threadId: event.threadID,
      marketplace: event.isMarketplace,
    });
  }
}
