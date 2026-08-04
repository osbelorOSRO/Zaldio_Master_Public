import { ThreadEventRepository } from './thread-event.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new ThreadEventRepository(prisma),
    prisma: prisma as any,
  };
}

describe('ThreadEventRepository', () => {
  it('insertThreadEvent usa threadId casteado a uuid, metadata con COALESCE y dedupe ON CONFLICT', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);
    const occurredAt = new Date('2026-07-11T12:00:00.000Z');

    await repo.insertThreadEvent({
      sessionId: 'sess-1',
      threadId: '550e8400-e29b-41d4-a716-446655440000',
      actorExternalId: 'actor-1',
      objectType: 'WHATSAPP',
      eventType: 'MESSAGE_INCOMING',
      eventSource: 'baileys',
      fromValue: null,
      toValue: null,
      userId: null,
      username: null,
      externalEventId: 'evt-1',
      messageExternalId: 'msg-1',
      direction: 'INCOMING',
      provider: 'BAILEYS',
      sourceChannel: 'wa',
      metadataJson: '{"foo":"bar"}',
      occurredAt,
      dedupeKey: 'dedupe-1',
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('$2::uuid'),
      'sess-1',
      '550e8400-e29b-41d4-a716-446655440000',
      'actor-1',
      'WHATSAPP',
      'MESSAGE_INCOMING',
      'baileys',
      null,
      null,
      null,
      null,
      'evt-1',
      'msg-1',
      'INCOMING',
      'BAILEYS',
      'wa',
      '{"foo":"bar"}',
      occurredAt,
      'dedupe-1',
    );
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("COALESCE($16::jsonb, '{}'::jsonb)"),
      'sess-1',
      '550e8400-e29b-41d4-a716-446655440000',
      'actor-1',
      'WHATSAPP',
      'MESSAGE_INCOMING',
      'baileys',
      null,
      null,
      null,
      null,
      'evt-1',
      'msg-1',
      'INCOMING',
      'BAILEYS',
      'wa',
      '{"foo":"bar"}',
      occurredAt,
      'dedupe-1',
    );
  });

  it('listMessages usa includeSystem como boolean SQL parameter y limite 1000', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.listMessages('sess-7', false);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        "($2::boolean = true OR direction <> 'SYSTEM' OR event_kind = 'bootstrap_greeting')",
      ),
      'sess-7',
      false,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 1000'),
      'sess-7',
      false,
    );
  });
});
