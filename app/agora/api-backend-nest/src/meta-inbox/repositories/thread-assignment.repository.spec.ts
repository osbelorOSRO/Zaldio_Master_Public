import { ThreadAssignmentRepository } from './thread-assignment.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
    $transaction: jest.fn(async (fn) => fn(prisma)),
  } as unknown as PrismaService;

  return {
    repo: new ThreadAssignmentRepository(prisma),
    prisma: prisma as any,
  };
}

describe('ThreadAssignmentRepository', () => {
  it('hasPhoneAccess devuelve true cuando el query encuentra filas', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([{ userId: 7 }]);

    await expect(repo.hasPhoneAccess(7, '+56912345678')).resolves.toBe(true);
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('FROM user_phone_access'),
      '+56912345678',
      7,
    );
  });

  it('countOpenThreadsForUsers usa ANY($1::int[]) y agrupa por assigned_user_id', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.countOpenThreadsForUsers([3, 5, 8]);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('assigned_user_id = ANY($1::int[])'),
      [3, 5, 8],
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('GROUP BY assigned_user_id'),
      [3, 5, 8],
    );
  });

  it('upsertRoundRobinCursor persiste con ON CONFLICT sobre scope_key', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.upsertRoundRobinCursor('tenant:phone:+569', 12);

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (scope_key)'),
      'tenant:phone:+569',
      12,
    );
  });

  it('runInTransaction delega en prisma.$transaction', async () => {
    const { repo, prisma } = makeRepo();

    await repo.runInTransaction(async () => 'ok');

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('executeClaim permite reclamar solo si sigue sin asignar o ya asignado al mismo user', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.executeClaim('sess-1', 9);

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        '(assigned_user_id IS NULL OR assigned_user_id = $2::integer)',
      ),
      'sess-1',
      9,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`assignment_source = 'claim'`),
      'sess-1',
      9,
    );
  });
});
