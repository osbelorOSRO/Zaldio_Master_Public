import { MetaConfigRepository } from './meta-config.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new MetaConfigRepository(prisma),
    prisma: prisma as any,
  };
}

describe('MetaConfigRepository', () => {
  it('findConfigRow apunta siempre a id 1', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findConfigRow();

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('FROM meta_app_config WHERE id = 1 LIMIT 1'),
    );
  });

  it('upsertConfigRow arma insert y update dinamicos con los mismos fields', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.upsertConfigRow(
      ['fanpage_id', 'verify_token'],
      ['123', 'secret'],
    );

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'INSERT INTO meta_app_config (id, fanpage_id, verify_token, updated_at)',
      ),
      '123',
      'secret',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'ON CONFLICT (id) DO UPDATE SET fanpage_id = $1, verify_token = $2, updated_at = NOW()',
      ),
      '123',
      'secret',
    );
  });
});
