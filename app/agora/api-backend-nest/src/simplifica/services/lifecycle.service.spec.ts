import { SimplificaAdminAuditRepository } from '../repositories/admin-audit.repository';
import { SimplificaFlowCatalogRepository } from '../repositories/flow-catalog.repository';
import { SimplificaPromptCatalogRepository } from '../repositories/prompt-catalog.repository';
import { SimplificaTextCatalogRepository } from '../repositories/text-catalog.repository';
import { SimplificaLifecycleService } from './lifecycle.service';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';

function makeService() {
  const textCatalog = {
    findStatusesByVersion: jest.fn(),
    transitionVersion: jest.fn(),
    findLatestPublishedVersion: jest.fn(),
  } as unknown as jest.Mocked<SimplificaTextCatalogRepository>;
  const flowCatalog = {
    findStatusesByVersion: jest.fn(),
    transitionVersion: jest.fn(),
    findLatestPublishedVersion: jest.fn(),
  } as unknown as jest.Mocked<SimplificaFlowCatalogRepository>;
  const promptCatalog = {
    findStatusesByVersion: jest.fn(),
    transitionVersion: jest.fn(),
    findLatestPublishedVersion: jest.fn(),
  } as unknown as jest.Mocked<SimplificaPromptCatalogRepository>;
  const adminAudit = {
    record: jest.fn(),
  } as unknown as jest.Mocked<SimplificaAdminAuditRepository>;

  const service = new SimplificaLifecycleService(
    textCatalog,
    flowCatalog,
    promptCatalog,
    adminAudit,
  );
  return { service, textCatalog, flowCatalog, promptCatalog, adminAudit };
}

describe('SimplificaLifecycleService — ciclo de vida único (sección 11)', () => {
  describe('publish (approved → published)', () => {
    it.each([['texto' as const], ['flujo' as const], ['prompt' as const]])(
      'publica una versión de %s cuando todas sus filas están approved',
      async (artifactType) => {
        const { service, textCatalog, flowCatalog, promptCatalog, adminAudit } =
          makeService();
        const repo = {
          texto: textCatalog,
          flujo: flowCatalog,
          prompt: promptCatalog,
        }[artifactType];
        (repo.findStatusesByVersion as jest.Mock).mockResolvedValue([
          { status: 'approved' },
          { status: 'approved' },
        ]);
        (repo.transitionVersion as jest.Mock).mockResolvedValue(2);

        const result = await service.publish(
          artifactType,
          3,
          'admin@zaldio',
          'go',
        );

        expect(result).toEqual({
          artifactType,
          version: 3,
          status: 'published',
          rowsUpdated: 2,
        });
        expect(repo.transitionVersion).toHaveBeenCalledWith(
          3,
          'approved',
          'published',
        );
        expect(adminAudit.record).toHaveBeenCalledWith({
          actionType: 'artifact_publish',
          sessionId: null,
          performedBy: 'admin@zaldio',
          fromVersion: null,
          toVersion: 3,
          reason: 'go',
        });
      },
    );

    it('rechaza si la versión no existe (NOT_FOUND)', async () => {
      const { service, textCatalog } = makeService();
      (textCatalog.findStatusesByVersion as jest.Mock).mockResolvedValue([]);

      await expect(
        service.publish('texto', 99, 'admin@zaldio'),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('rechaza si alguna fila no está en approved (VALIDATION_ERROR)', async () => {
      const { service, textCatalog } = makeService();
      (textCatalog.findStatusesByVersion as jest.Mock).mockResolvedValue([
        { status: 'approved' },
        { status: 'draft' },
      ]);

      await expect(
        service.publish('texto', 3, 'admin@zaldio'),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
      expect(textCatalog.transitionVersion).not.toHaveBeenCalled();
    });

    it('rechaza publicar una versión ya published (VALIDATION_ERROR, no repite el efecto)', async () => {
      const { service, textCatalog } = makeService();
      (textCatalog.findStatusesByVersion as jest.Mock).mockResolvedValue([
        { status: 'published' },
      ]);

      await expect(
        service.publish('texto', 3, 'admin@zaldio'),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('detecta modificación concurrente cuando el UPDATE afecta menos filas de las esperadas (REVISION_CONFLICT)', async () => {
      const { service, textCatalog } = makeService();
      (textCatalog.findStatusesByVersion as jest.Mock).mockResolvedValue([
        { status: 'approved' },
        { status: 'approved' },
      ]);
      (textCatalog.transitionVersion as jest.Mock).mockResolvedValue(1);

      await expect(
        service.publish('texto', 3, 'admin@zaldio'),
      ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    });
  });

  describe('rollback (published → rolled_back)', () => {
    it('revierte una versión publicada y audita el evento', async () => {
      const { service, flowCatalog, adminAudit } = makeService();
      (flowCatalog.findStatusesByVersion as jest.Mock).mockResolvedValue([
        { status: 'published' },
      ]);
      (flowCatalog.transitionVersion as jest.Mock).mockResolvedValue(1);

      const result = await service.rollback(
        'flujo',
        2,
        'admin@zaldio',
        'bug en nodo',
      );

      expect(result).toEqual({
        artifactType: 'flujo',
        version: 2,
        status: 'rolled_back',
        rowsUpdated: 1,
      });
      expect(flowCatalog.transitionVersion).toHaveBeenCalledWith(
        2,
        'published',
        'rolled_back',
      );
      expect(adminAudit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actionType: 'artifact_rollback',
          toVersion: 2,
        }),
      );
    });

    it('rechaza revertir una versión que no está published (p. ej. draft)', async () => {
      const { service, promptCatalog } = makeService();
      (promptCatalog.findStatusesByVersion as jest.Mock).mockResolvedValue([
        { status: 'draft' },
      ]);

      await expect(
        service.rollback('prompt', 1, 'admin@zaldio'),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
      expect(promptCatalog.transitionVersion).not.toHaveBeenCalled();
    });
  });

  describe('resolveCurrentPublishedVersion (sección 11.2, fallback tras rollback)', () => {
    it('devuelve la última versión published', async () => {
      const { service, flowCatalog } = makeService();
      (flowCatalog.findLatestPublishedVersion as jest.Mock).mockResolvedValue(
        4,
      );

      await expect(
        service.resolveCurrentPublishedVersion('flujo'),
      ).resolves.toBe(4);
    });

    it('falla explícito con 503 TEMPORARY_BACKEND_FAILURE cuando no queda ninguna versión published', async () => {
      const { service, promptCatalog } = makeService();
      (promptCatalog.findLatestPublishedVersion as jest.Mock).mockResolvedValue(
        null,
      );

      await expect(
        service.resolveCurrentPublishedVersion('prompt'),
      ).rejects.toBeInstanceOf(SimplificaDomainException);
      await expect(
        service.resolveCurrentPublishedVersion('prompt'),
      ).rejects.toMatchObject({ code: 'TEMPORARY_BACKEND_FAILURE' });
    });
  });
});
