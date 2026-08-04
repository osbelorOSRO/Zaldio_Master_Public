import { WhatsappIdentityRepository } from './whatsapp-identity.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
    $transaction: jest.fn(async (fn) => fn(prisma)),
  } as unknown as PrismaService;

  return {
    repo: new WhatsappIdentityRepository(prisma),
    prisma: prisma as any,
  };
}

describe('WhatsappIdentityRepository', () => {
  it('findContactByActorOrPhone resuelve actor, jid o phone con guardas de string no vacio', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findContactByActorOrPhone(
      'actor-1',
      '123@s.whatsapp.net',
      '+56912345678',
    );

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`($1::text <> '' AND actor_external_id = $1)`),
      'actor-1',
      '123@s.whatsapp.net',
      '+56912345678',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`OR ($3::text <> '' AND phone = $3)`),
      'actor-1',
      '123@s.whatsapp.net',
      '+56912345678',
    );
  });

  it('findLatestWhatsappMessageMeta exige content_json wa y ordena por occurred_at desc', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findLatestWhatsappMessageMeta('sess-1', 'actor-1');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`AND content_json ? 'wa'`),
      'sess-1',
      'actor-1',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY occurred_at DESC'),
      'sess-1',
      'actor-1',
    );
  });

  it('updateContactBlockMetadata mergea metadata.wa con jsonb patch', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([
      { updatedAt: new Date('2026-07-13T12:00:00.000Z') },
    ]);

    await repo.updateContactBlockMetadata('actor-9', '{"blocked":true}');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        `COALESCE(metadata->'wa', '{}'::jsonb) || $2::jsonb`,
      ),
      'actor-9',
      '{"blocked":true}',
    );
  });

  it('runInTransaction delega en prisma.$transaction', async () => {
    const { repo, prisma } = makeRepo();

    await repo.runInTransaction(async () => 'ok');

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('listWaAdLeadStats usa limit interpolado y filtro opcional por source_id', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.listWaAdLeadStats('src-1', 20);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("WHERE ($1::text = '' OR source_id = $1)"),
      'src-1',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 20'),
      'src-1',
    );
  });
});
