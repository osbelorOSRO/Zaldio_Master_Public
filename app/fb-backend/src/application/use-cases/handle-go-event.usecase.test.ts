import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HandleGoEventUseCase } from './handle-go-event.usecase';
import { postIncomingEvent } from '../../infrastructure/backend-api.client';

vi.mock('../../infrastructure/backend-api.client', () => ({
  postIncomingEvent: vi.fn(),
}));

describe('HandleGoEventUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwardea evento FCA base a Nest', async () => {
    const useCase = new HandleGoEventUseCase();

    await useCase.execute({
      sessionKey: 'default',
      threadID: 'thread-1',
      senderID: 'sender-1',
      message: 'hola',
      isMarketplace: false,
      timestamp: 1710000000000,
    });

    expect(postIncomingEvent).toHaveBeenCalledOnce();
    expect(postIncomingEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        externalEventId: 'go-sender-1-1710000000000',
        actorExternalId: 'sender-1',
        provider: 'FCA',
        objectType: 'FACEBOOK',
        pipeline: 'MESSAGES',
        eventType: 'messaging.message',
        payload: expect.objectContaining({
          threadID: 'thread-1',
          message: expect.objectContaining({
            text: 'hola',
          }),
        }),
      }),
    );
  });

  it('incluye bloque marketplace cuando corresponde', async () => {
    const useCase = new HandleGoEventUseCase();

    await useCase.execute({
      sessionKey: 'default',
      threadID: 'thread-1',
      senderID: 'sender-1',
      message: '',
      isMarketplace: true,
      listingID: 'listing-1',
      listingTitle: 'Oferta',
      listingSubtitle: 'Semi nuevo',
      listingUrl: 'https://example.test/listing/1',
      listingImageUrl: 'https://example.test/img.jpg',
      listingDescription: 'Detalle',
      timestamp: 1710000000000,
    });

    expect(postIncomingEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          marketplace: {
            sourceId: 'listing-1',
            itemUrl: 'https://example.test/listing/1',
            title: 'Oferta',
            subtitle: 'Semi nuevo',
            description: 'Detalle',
            imageUrl: 'https://example.test/img.jpg',
          },
        }),
      }),
    );
  });

  it('no forwardea eventos incompletos', async () => {
    const useCase = new HandleGoEventUseCase();

    await useCase.execute({
      sessionKey: 'default',
      threadID: '',
      senderID: 'sender-1',
      message: 'hola',
      isMarketplace: false,
      timestamp: 1710000000000,
    });

    await useCase.execute({
      sessionKey: 'default',
      threadID: 'thread-1',
      senderID: 'sender-1',
      message: '',
      isMarketplace: false,
      timestamp: 1710000000000,
    });

    expect(postIncomingEvent).not.toHaveBeenCalled();
  });
});
