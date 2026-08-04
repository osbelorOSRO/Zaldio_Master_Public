import { SignalClassificationContextService } from './signal-classification-context.service';

const mockRepo = {
  findMessageRefByExternalEventId: jest.fn(),
};

const mockThreadEvent = {
  listMessages: jest.fn(),
};

function makeService() {
  return new SignalClassificationContextService(
    mockRepo as any,
    mockThreadEvent as any,
  );
}

describe('SignalClassificationContextService', () => {
  let service: SignalClassificationContextService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = makeService();
  });

  it('arma el payload desde thread_messages canonico', async () => {
    mockRepo.findMessageRefByExternalEventId.mockResolvedValue({
      sessionId: 'META:PAGE:actor-1',
      eventKind: 'message',
    });
    mockThreadEvent.listMessages.mockResolvedValue([
      {
        sessionId: 'META:PAGE:actor-1',
        direction: 'INCOMING',
        eventKind: 'message',
        contentText: 'Hola',
        occurredAt: new Date('2026-07-01T10:00:00.000Z'),
      },
      {
        sessionId: 'META:PAGE:actor-1',
        direction: 'OUTGOING',
        eventKind: 'message_echo',
        contentText: 'Te ayudo',
        occurredAt: new Date('2026-07-01T10:01:00.000Z'),
      },
    ]);

    const result = await service.build({
      externalEventId: 'evt-1',
      eventKind: 'message',
      isEcho: false,
    });

    expect(result).toEqual({
      sessionId: 'META:PAGE:actor-1',
      eventKind: 'message',
      isEcho: false,
      history: [
        {
          session_id: 'META:PAGE:actor-1',
          direction: 'INCOMING',
          event_kind: 'message',
          content_text: 'Hola',
          occurred_at: '2026-07-01T10:00:00.000Z',
        },
        {
          session_id: 'META:PAGE:actor-1',
          direction: 'OUTGOING',
          event_kind: 'message_echo',
          content_text: 'Te ayudo',
          occurred_at: '2026-07-01T10:01:00.000Z',
        },
      ],
    });
  });

  it('falla cuando no encuentra la fila canonica del evento', async () => {
    mockRepo.findMessageRefByExternalEventId.mockResolvedValue(null);

    await expect(
      service.build({
        externalEventId: 'evt-missing',
        eventKind: 'message',
        isEcho: false,
      }),
    ).rejects.toThrow(
      'Missing thread_messages row for externalEventId=evt-missing',
    );
  });
});
