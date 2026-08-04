import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaAdminAuditRepository } from './admin-audit.repository';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
  } as unknown as PrismaService;
  return {
    repo: new SimplificaAdminAuditRepository(prisma),
    prisma: prisma as any,
  };
}

const baseRow = {
  auditId: 'audit-1',
  actionType: 'flow_migration',
  sessionId: 'sess-1',
  performedBy: 'admin@zaldio',
  fromVersion: 1,
  toVersion: 2,
  reason: 'nodo obsoleto',
  createdAt: new Date('2026-07-22T00:00:00.000Z'),
};

describe('SimplificaAdminAuditRepository', () => {
  describe('record', () => {
    it('inserta y devuelve la fila (sección 16.14)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.record({
        actionType: 'flow_migration',
        sessionId: 'sess-1',
        performedBy: 'admin@zaldio',
        fromVersion: 1,
        toVersion: 2,
        reason: 'nodo obsoleto',
      });

      expect(result).toEqual(baseRow);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO simplifica_admin_audit'),
        'flow_migration',
        'sess-1',
        'admin@zaldio',
        1,
        2,
        'nodo obsoleto',
      );
    });

    it('sessionId es NULL para acciones globales (artifact_publish/artifact_rollback)', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([
        {
          ...baseRow,
          actionType: 'artifact_publish',
          sessionId: null,
          fromVersion: null,
        },
      ]);

      await repo.record({
        actionType: 'artifact_publish',
        performedBy: 'admin@zaldio',
        toVersion: 3,
      });

      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.any(String),
        'artifact_publish',
        null,
        'admin@zaldio',
        null,
        3,
        null,
      );
    });
  });

  describe('findBySessionId', () => {
    it('consulta por session_id ordenado por created_at desc', async () => {
      const { repo, prisma } = makeRepo();
      prisma.$queryRawUnsafe.mockResolvedValueOnce([baseRow]);

      const result = await repo.findBySessionId('sess-1');

      expect(result).toEqual([baseRow]);
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('WHERE session_id = $1'),
        'sess-1',
      );
    });
  });
});
