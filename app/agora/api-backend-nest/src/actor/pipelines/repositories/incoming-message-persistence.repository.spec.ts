import { IncomingMessagePersistenceRepository } from './incoming-message-persistence.repository';
import { PrismaService } from '../../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
    threads: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    thread_messages: {
      findFirst: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new IncomingMessagePersistenceRepository(prisma),
    prisma: prisma as any,
  };
}

describe('IncomingMessagePersistenceRepository', () => {
  it('insertThreadMessage serializa contentJson y delega al SQL parametrizado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ externalEventId: 'evt-1' }]);

    const occurredAt = new Date('2026-01-01T00:00:00.000Z');
    const payload = { text: 'hola', nested: { ok: true } };

    const result = await repo.insertThreadMessage({
      sessionId: 'sess-1',
      externalEventId: 'evt-1',
      messageExternalId: 'wamid.1',
      actorExternalId: 'actor-1',
      provider: 'META',
      objectType: 'PAGE',
      sourceChannel: 'meta_page',
      eventKind: 'message',
      direction: 'INCOMING',
      contentText: 'hola',
      contentJson: payload,
      occurredAt,
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO thread_messages'),
      'sess-1',
      'evt-1',
      'wamid.1',
      'actor-1',
      'META',
      'PAGE',
      'meta_page',
      'message',
      'INCOMING',
      'hola',
      JSON.stringify(payload),
      occurredAt,
    );
    expect(result).toEqual([{ externalEventId: 'evt-1' }]);
  });

  it('upsertThreadRecord compone metadata legacy/thread y usa executeRawUnsafe', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.upsertThreadRecord({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      objectType: 'WHATSAPP',
      sourceChannel: 'baileys',
      lastMessageText: 'hola',
      lastDirection: 'INCOMING',
      lastMessageAt: new Date('2026-01-01T00:00:00.000Z'),
      legacyMetadataJson: '{"legacy":true}',
      threadMetadataJson: '{"route":"n8n"}',
      attentionMode: 'N8N',
      fcaSessionId: null,
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO threads'),
      'sess-1',
      'actor-1',
      'WHATSAPP',
      'baileys',
      'hola',
      'INCOMING',
      expect.any(Date),
      '{"legacy":true}',
      '{"route":"n8n"}',
      'N8N',
      null,
    );
  });

  it('upsertThreadRecord permite reabrir un CLOSED con attention_mode recalculado ante INCOMING', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.upsertThreadRecord({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      objectType: 'WHATSAPP',
      sourceChannel: 'baileys',
      lastMessageText: 'hola',
      lastDirection: 'INCOMING',
      lastMessageAt: new Date('2026-01-01T00:00:00.000Z'),
      legacyMetadataJson: null,
      threadMetadataJson: null,
      attentionMode: 'SIMPLIFICA',
      fcaSessionId: null,
    });

    const sql = prisma.$executeRawUnsafe.mock.calls[0][0] as string;
    expect(sql).toContain("threads.thread_status = 'CLOSED'");
    expect(sql).toContain("THEN 'OPEN'");
    expect(sql).toContain('THEN EXCLUDED.attention_mode');
    expect(sql).toContain("THEN 'inicio'");
  });

  it('findLatestThreadByActor agrega filtro startsWith cuando se entrega prefijo', async () => {
    const { repo, prisma } = makeRepo();
    prisma.threads.findFirst.mockResolvedValue({ session_id: 'wa:1' });

    await repo.findLatestThreadByActor('actor-1', 'WHATSAPP', 'wa:');

    expect(prisma.threads.findFirst).toHaveBeenCalledWith({
      where: {
        actor_external_id: 'actor-1',
        object_type: 'WHATSAPP',
        session_id: { startsWith: 'wa:' },
      },
      orderBy: [
        { updated_at: 'desc' },
        { last_message_at: { sort: 'desc', nulls: 'last' } },
      ],
      select: { session_id: true, thread_status: true },
    });
  });
});
