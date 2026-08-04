import { ThreadRepository } from './thread.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
    meta_inbox_contacts: {
      findUnique: jest.fn(),
    },
    threads: {
      findFirst: jest.fn(),
      upsert: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new ThreadRepository(prisma),
    prisma: prisma as any,
  };
}

describe('ThreadRepository', () => {
  it('findThreadsList compone el SQL con cláusulas dinámicas y paginación', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findThreadsList({
      statusClause: `t.thread_status = 'OPEN'`,
      objectTypeClause: `AND t.object_type = 'WHATSAPP'`,
      attentionModeClause: `AND t.attention_mode = 'HUMAN'`,
      scopeClause: `AND t.assigned_user_id = 7`,
      limit: 25,
      offset: 50,
    });

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`WHERE t.thread_status = 'OPEN'`),
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`AND t.object_type = 'WHATSAPP'`),
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`LIMIT 25`),
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`OFFSET 50`),
    );
  });

  it('findPreferredThreadByActor pasa includeClosed como boolean SQL parameter', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findPreferredThreadByActor('actor-1', 'WHATSAPP', false);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        `($3::boolean = true OR t.thread_status <> 'CLOSED')`,
      ),
      'actor-1',
      'WHATSAPP',
      false,
    );
  });

  it('findStageTemplatePaths delega al SELECT ordenado por posición', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findStageTemplatePaths('inicio');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`FROM stage_templates`),
      'inicio',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`ORDER BY posicion ASC NULLS LAST`),
      'inicio',
    );
  });

  it('upsertThreadRecord serializa routingMetadata y usa executeRawUnsafe', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);
    const lastMessageAt = new Date('2026-01-01T00:00:00.000Z');

    await repo.upsertThreadRecord({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      objectType: 'WHATSAPP',
      sourceChannel: 'baileys',
      lastMessageText: 'hola',
      lastDirection: 'INCOMING',
      lastMessageAt,
      routingMetadata: { route: 'n8n', source: 'agenda' },
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`INSERT INTO threads`),
      'sess-1',
      'actor-1',
      'WHATSAPP',
      'baileys',
      'hola',
      'INCOMING',
      lastMessageAt,
      JSON.stringify({ route: 'n8n', source: 'agenda' }),
    );
  });
});
