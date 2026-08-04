import { IncomingLeadRepository } from './incoming-lead.repository';
import { PrismaService } from '../../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $executeRawUnsafe: jest.fn(),
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new IncomingLeadRepository(prisma),
    prisma: prisma as any,
  };
}

describe('IncomingLeadRepository', () => {
  it('upsertWhatsappAdLead serializa metadata y mergea con ON CONFLICT', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.upsertWhatsappAdLead({
      sourceId: 'src-1',
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      pnJid: null,
      lidJid: null,
      sourceUrl: null,
      title: 'Oferta',
      thumbnailUrl: null,
      originalImageUrl: null,
      firstMessageText: null,
      metadata: { adId: '123' },
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (source_id, session_id)'),
      'src-1',
      'sess-1',
      'actor-1',
      null,
      null,
      null,
      'Oferta',
      null,
      null,
      null,
      JSON.stringify({ adId: '123' }),
    );
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        "metadata = COALESCE(wa_ad_leads.metadata, '{}'::jsonb) || EXCLUDED.metadata",
      ),
      'src-1',
      'sess-1',
      'actor-1',
      null,
      null,
      null,
      'Oferta',
      null,
      null,
      null,
      JSON.stringify({ adId: '123' }),
    );
  });

  it('upsertFcaMarketplaceLead incrementa seen_count y mergea metadata jsonb', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.upsertFcaMarketplaceLead({
      sourceId: 'src-2',
      sessionId: 'sess-2',
      actorExternalId: 'actor-2',
      sourceUrl: 'https://m',
      title: 'Item',
      description: 'Desc',
      imageUrl: 'https://img',
      firstMessageText: 'hola',
      metadata: { marketplace: true },
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'seen_count  = fca_marketplace_leads.seen_count + 1',
      ),
      'src-2',
      'sess-2',
      'actor-2',
      'https://m',
      'Item',
      'Desc',
      'https://img',
      'hola',
      JSON.stringify({ marketplace: true }),
    );
  });

  it('setThreadMarketplaceMetadata escribe solo si no existe marketplace previo', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.setThreadMarketplaceMetadata('sess-9', {
      sourceId: 'src-9',
      itemUrl: null,
      title: 'T',
      description: null,
      imageUrl: null,
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("(metadata->>'marketplace') IS NULL"),
      JSON.stringify({
        marketplace: {
          sourceId: 'src-9',
          itemUrl: null,
          title: 'T',
          description: null,
          imageUrl: null,
        },
      }),
      'sess-9',
    );
  });

  it('findLatestFcaMarketplaceImageUrl devuelve null si no hay filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await expect(repo.findLatestFcaMarketplaceImageUrl('src-0')).resolves.toBe(
      null,
    );
  });

  it('replaceFcaMarketplaceImageUrl actualiza todas las filas por source_id', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(2);

    await repo.replaceFcaMarketplaceImageUrl('src-7', 'http://cdn/img.jpg');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE fca_marketplace_leads'),
      'src-7',
      'http://cdn/img.jpg',
    );
  });

  it('findLatestWhatsappAdImageUrls devuelve null/null si no hay filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await expect(
      repo.findLatestWhatsappAdImageUrls('wa-src-0'),
    ).resolves.toEqual({
      thumbnailUrl: null,
      originalImageUrl: null,
    });
  });

  it('replaceWhatsappAdImageUrls actualiza URLs durables por source_id', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(2);

    await repo.replaceWhatsappAdImageUrls('wa-src-7', {
      thumbnailUrl: 'http://cdn/thumb.jpg',
      originalImageUrl: 'http://cdn/original.jpg',
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE wa_ad_leads'),
      'wa-src-7',
      'http://cdn/thumb.jpg',
      'http://cdn/original.jpg',
    );
  });

  it('syncThreadMarketplaceImageUrl reescribe metadata.marketplace.imageUrl por sourceId', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.syncThreadMarketplaceImageUrl(
      'src-8',
      'http://cdn/internal.jpg',
    );

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("metadata->'marketplace'->>'sourceId' = $2"),
      'http://cdn/internal.jpg',
      'src-8',
    );
  });
});
