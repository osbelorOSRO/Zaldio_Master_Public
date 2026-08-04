import { Test, TestingModule } from '@nestjs/testing';
import { ActorEventsRepository } from './repositories/actor-events.repository';
import { ActorEventsService, ActorEventInput } from './actor-events.service';

const mockRepo = {
  create: jest.fn(),
};

const EVENT_STUB: ActorEventInput = {
  externalEventId: 'ext-001',
  actorExternalId: 'wa-56912345678@s.whatsapp.net',
  provider: 'whatsapp',
  objectType: 'message',
  pipeline: 'bandeja_meta',
  eventType: 'incoming',
  payload: { text: 'hola' },
  occurredAt: '2026-06-01T12:00:00Z',
};

describe('ActorEventsService', () => {
  let service: ActorEventsService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActorEventsService,
        { provide: ActorEventsRepository, useValue: mockRepo },
      ],
    }).compile();

    service = module.get<ActorEventsService>(ActorEventsService);
  });

  describe('registerEvent', () => {
    it('crea un evento en event_history', async () => {
      mockRepo.create.mockResolvedValue({ id: 'uuid-1' });

      await service.registerEvent(EVENT_STUB);

      expect(mockRepo.create).toHaveBeenCalledWith({
        externalEventId: 'ext-001',
        actorExternalId: 'wa-56912345678@s.whatsapp.net',
        provider: 'whatsapp',
        objectType: 'message',
        pipeline: 'bandeja_meta',
        eventType: 'incoming',
        payload: { text: 'hola' },
        occurredAt: expect.any(Date),
      });
    });

    it('ignora eventos duplicados (P2002)', async () => {
      const prismaError = { code: 'P2002', message: 'Unique constraint' };
      mockRepo.create.mockRejectedValue(prismaError);

      await expect(service.registerEvent(EVENT_STUB)).resolves.toBeUndefined();
    });

    it('propaga otros errores de Prisma', async () => {
      const dbError = new Error('Connection lost');
      mockRepo.create.mockRejectedValue(dbError);

      await expect(service.registerEvent(EVENT_STUB)).rejects.toThrow(
        'Connection lost',
      );
    });
  });
});
