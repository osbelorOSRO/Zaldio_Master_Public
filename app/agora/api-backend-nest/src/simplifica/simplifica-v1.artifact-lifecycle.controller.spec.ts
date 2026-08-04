import { SimplificaV1Controller } from './simplifica-v1.controller';
import { SimplificaBootstrapService } from './services/bootstrap.service';
import { SimplificaDecisionCommitService } from './services/decision-commit.service';
import { SimplificaSlotsService } from './services/slots.service';
import { SimplificaHandoffService } from './services/handoff.service';
import { SimplificaConfigRuntimeService } from './services/config-runtime.service';
import { SimplificaLifecycleService } from './services/lifecycle.service';
import { SimplificaCheckpointMigrationService } from './services/checkpoint-migration.service';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { SimplificaDomainException } from './errors/simplifica-domain.exception';

function makeController() {
  const lifecycle = {
    publish: jest.fn(),
    rollback: jest.fn(),
  } as unknown as jest.Mocked<SimplificaLifecycleService>;
  const checkpointMigration = {
    migrate: jest.fn(),
  } as unknown as jest.Mocked<SimplificaCheckpointMigrationService>;

  const controller = new SimplificaV1Controller(
    {} as unknown as SimplificaBootstrapService,
    {} as unknown as SimplificaDecisionCommitService,
    {} as unknown as SimplificaSlotsService,
    {} as unknown as SimplificaHandoffService,
    {} as unknown as MetaInboxService,
    {} as unknown as SimplificaConfigRuntimeService,
    lifecycle,
    checkpointMigration,
    {} as any,
  );

  return { controller, lifecycle, checkpointMigration };
}

describe('SimplificaV1Controller — publish/rollback/migrate (TASK-055-059)', () => {
  describe('POST config/:artifactType/publish', () => {
    it.each([['texto'], ['flujo'], ['prompt']])(
      'delega en SimplificaLifecycleService.publish para artifactType=%s',
      async (artifactType) => {
        const { controller, lifecycle } = makeController();
        const expected = {
          artifactType,
          version: 3,
          status: 'published',
          rowsUpdated: 2,
        };
        (lifecycle.publish as jest.Mock).mockResolvedValue(expected);

        const result = await controller.publishArtifact(artifactType, {
          version: 3,
          performedBy: 'admin@zaldio',
          reason: 'go',
        });

        expect(lifecycle.publish).toHaveBeenCalledWith(
          artifactType,
          3,
          'admin@zaldio',
          'go',
        );
        expect(result).toBe(expected);
      },
    );

    it('rechaza un artifactType inválido antes de llegar al service (VALIDATION_ERROR)', async () => {
      const { controller, lifecycle } = makeController();

      expect(() =>
        controller.publishArtifact('flujo_invalido', {
          version: 1,
          performedBy: 'admin@zaldio',
        }),
      ).toThrow(SimplificaDomainException);
      expect(lifecycle.publish).not.toHaveBeenCalled();
    });
  });

  describe('POST config/:artifactType/rollback', () => {
    it('delega en SimplificaLifecycleService.rollback', async () => {
      const { controller, lifecycle } = makeController();
      const expected = {
        artifactType: 'flujo',
        version: 2,
        status: 'rolled_back',
        rowsUpdated: 1,
      };
      (lifecycle.rollback as jest.Mock).mockResolvedValue(expected);

      const result = await controller.rollbackArtifact('flujo', {
        version: 2,
        performedBy: 'admin@zaldio',
        reason: 'bug',
      });

      expect(lifecycle.rollback).toHaveBeenCalledWith(
        'flujo',
        2,
        'admin@zaldio',
        'bug',
      );
      expect(result).toBe(expected);
    });

    it('rechaza un artifactType inválido antes de llegar al service', () => {
      const { controller, lifecycle } = makeController();

      expect(() =>
        controller.rollbackArtifact('nope', {
          version: 1,
          performedBy: 'admin@zaldio',
        }),
      ).toThrow(SimplificaDomainException);
      expect(lifecycle.rollback).not.toHaveBeenCalled();
    });
  });

  describe('POST checkpoints/:sessionId/migrate', () => {
    it('delega en SimplificaCheckpointMigrationService.migrate con el sessionId del path', async () => {
      const { controller, checkpointMigration } = makeController();
      const expected = { revision: 1, flowVersion: 2 };
      (checkpointMigration.migrate as jest.Mock).mockResolvedValue(expected);

      const result = await controller.migrateCheckpoint('sess-1', {
        targetFlowVersion: 2,
        reason: 'nodo actualizado',
        performedBy: 'admin@zaldio',
      });

      expect(checkpointMigration.migrate).toHaveBeenCalledWith({
        sessionId: 'sess-1',
        targetFlowVersion: 2,
        reason: 'nodo actualizado',
        performedBy: 'admin@zaldio',
      });
      expect(result).toBe(expected);
    });
  });
});
