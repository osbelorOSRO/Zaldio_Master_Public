import { StageControlRepository } from './stage-control.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
    $transaction: jest.fn(),
  } as unknown as PrismaService;

  return {
    repo: new StageControlRepository(prisma),
    prisma: prisma as any,
  };
}

describe('StageControlRepository', () => {
  it('runInTransaction delega a prisma.$transaction', async () => {
    const { repo, prisma } = makeRepo();
    const fn = jest.fn();
    prisma.$transaction.mockResolvedValue('ok');

    await expect(repo.runInTransaction(fn as any)).resolves.toBe('ok');

    expect(prisma.$transaction).toHaveBeenCalledWith(fn);
  });

  it('findActiveEntry busca solo estados activos y limita al ultimo registro', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findActiveEntry('sess-1', 'inicio');

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`status IN ('pendiente', 'nota_guardada')`),
      'sess-1',
      'inicio',
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 1'),
      'sess-1',
      'inicio',
    );
  });

  it('setThreadFlowIfNull protege el write con thread_flow IS NULL', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.setThreadFlowIfNull('sess-2', 'venta');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('thread_flow IS NULL'),
      'venta',
      'sess-2',
    );
  });

  it('updateThreadStageIfCurrent protege concurrencia con stage esperado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await expect(
      repo.updateThreadStageIfCurrent('sess-1', 'inicio', 'oferta'),
    ).resolves.toBe(1);

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE session_id = $2 AND thread_stage = $3'),
      'oferta',
      'sess-1',
      'inicio',
    );
  });

  it('métodos transaccionales usan el cliente recibido', async () => {
    const { repo } = makeRepo();
    const tx = {
      $queryRawUnsafe: jest.fn().mockResolvedValue([]),
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
    };

    await repo.findThreadStage('sess-1', tx as any);
    await repo.findActiveEntry('sess-1', 'inicio', tx as any);
    await repo.updateHistoryAdvance('10', 'oferta', 'oferta', tx as any);
    await repo.insertHistoryAdvance(
      'sess-1',
      'inicio',
      'oferta',
      'oferta',
      7,
      tx as any,
    );
    await repo.updateThreadStageIfCurrent(
      'sess-1',
      'inicio',
      'oferta',
      tx as any,
    );
    await repo.setThreadFlowIfNull('sess-1', 'offers_first', tx as any);
    await repo.insertHistoryPending('sess-1', 'oferta', 7, tx as any);

    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(5);
  });

  it('updateHistoryAction usa COALESCE para no borrar nota y convierte id a BigInt', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.updateHistoryAction('42', null, 'avanzar', 'archivado');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('nota = COALESCE($1, nota)'),
      null,
      'avanzar',
      'archivado',
      BigInt(42),
    );
  });

  it('updateHistoryUnarchive fija action avanzar y convierte id a BigInt', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.updateHistoryUnarchive('99', 'pendiente');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(`action = 'avanzar'`),
      'pendiente',
      BigInt(99),
    );
  });
});
