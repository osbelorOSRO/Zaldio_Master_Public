import { ConfigService } from '@nestjs/config';
import { SimplificaBootstrapService } from './bootstrap.service';
import { SimplificaLifecycleService } from './lifecycle.service';
import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import { SimplificaBootstrapRepository } from '../repositories/bootstrap.repository';
import { SimplificaSlotsRepository } from '../repositories/slots.repository';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';

function makeService() {
  const checkpoints = {
    createInitial: jest.fn(),
  } as unknown as jest.Mocked<SimplificaCheckpointRepository>;
  const slots = {
    findBySessionAndType: jest.fn().mockResolvedValue(null),
  } as unknown as jest.Mocked<SimplificaSlotsRepository>;
  const repo = {
    findThreadBySessionId: jest.fn(),
    computeOfferCatalogSnapshot: jest.fn().mockResolvedValue('sha256:catalog'),
    findLatestOfferEvent: jest.fn().mockResolvedValue(null),
    findCommercialCheckById: jest.fn(),
    findContactDisplayName: jest.fn().mockResolvedValue(null),
  } as unknown as jest.Mocked<SimplificaBootstrapRepository>;
  const config = {
    get: jest.fn().mockReturnValue(undefined),
  } as unknown as ConfigService;
  const lifecycle = {
    resolveCurrentPublishedVersion: jest.fn().mockResolvedValue(1),
  } as unknown as jest.Mocked<SimplificaLifecycleService>;

  return {
    service: new SimplificaBootstrapService(
      checkpoints,
      slots,
      repo,
      config,
      lifecycle,
    ),
    checkpoints,
    slots,
    repo,
    config,
    lifecycle,
  };
}

const checkpointRow = {
  checkpointId: 'cp-1',
  sessionId: 'sess-1',
  actorId: 'actor-1',
  flowId: 'sin_clasificar',
  flowVersion: 1,
  nodeId: 'inicio',
  revision: 0,
  pendingFocusId: null,
  activeEvaluationId: null,
  status: 'active',
  textCatalogVersion: 1,
  offerCatalogSnapshot: 'sha256:catalog',
  promptVersion: 1,
  schemaVersion: 1,
  createdAt: new Date('2026-07-19T00:00:00.000Z'),
  updatedAt: new Date('2026-07-19T00:00:00.000Z'),
};

describe('SimplificaBootstrapService', () => {
  it('404 NOT_FOUND si el hilo no existe', async () => {
    const { service, repo } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue(null);

    await expect(
      service.bootstrap({ sessionId: 'sess-x', actorId: 'actor-x' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('422 VALIDATION_ERROR si actorId no coincide con el hilo', async () => {
    const { service, repo } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-real',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    });

    await expect(
      service.bootstrap({ sessionId: 'sess-1', actorId: 'actor-equivocado' }),
    ).rejects.toBeInstanceOf(SimplificaDomainException);
  });

  it('crea el checkpoint inicial con nodeId/flowId fijos y las versiones published de flujo/texto/prompt', async () => {
    const { service, repo, checkpoints, lifecycle } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    });
    (checkpoints.createInitial as jest.Mock).mockResolvedValue(checkpointRow);

    await service.bootstrap({ sessionId: 'sess-1', actorId: 'actor-1' });

    expect(lifecycle.resolveCurrentPublishedVersion).toHaveBeenCalledWith(
      'flujo',
    );
    expect(lifecycle.resolveCurrentPublishedVersion).toHaveBeenCalledWith(
      'texto',
    );
    expect(lifecycle.resolveCurrentPublishedVersion).toHaveBeenCalledWith(
      'prompt',
    );
    expect(checkpoints.createInitial).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'sess-1',
        actorId: 'actor-1',
        nodeId: 'inicio',
        flowId: 'sin_clasificar',
        flowVersion: 1,
        textCatalogVersion: 1,
        promptVersion: 1,
        schemaVersion: 1,
        offerCatalogSnapshot: 'sha256:catalog',
      }),
    );
  });

  it('propaga el error si no hay ninguna versión published para un artefacto (503 TEMPORARY_BACKEND_FAILURE)', async () => {
    const { service, repo, lifecycle } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    });
    (lifecycle.resolveCurrentPublishedVersion as jest.Mock).mockRejectedValue(
      new SimplificaDomainException(
        'TEMPORARY_BACKEND_FAILURE',
        "No existe versión published para el artefacto 'texto'",
        { artifactType: 'texto' },
      ),
    );

    await expect(
      service.bootstrap({ sessionId: 'sess-1', actorId: 'actor-1' }),
    ).rejects.toMatchObject({ code: 'TEMPORARY_BACKEND_FAILURE' });
  });

  it('la evaluación activa se consulta siempre acotada por sessionId, nunca por actorId', async () => {
    const { service, repo, checkpoints } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    });
    (checkpoints.createInitial as jest.Mock).mockResolvedValue({
      ...checkpointRow,
      activeEvaluationId: 'chk-1',
    });
    (repo.findCommercialCheckById as jest.Mock).mockResolvedValue({
      commercialCheckId: 'chk-1',
      checkType: 'rut',
      status: 'processing',
    });

    const result = await service.bootstrap({
      sessionId: 'sess-1',
      actorId: 'actor-1',
    });

    expect(repo.findCommercialCheckById).toHaveBeenCalledWith(
      'chk-1',
      'sess-1',
    );
    expect(result.activeEvaluation).toEqual({
      commercialCheckId: 'chk-1',
      checkType: 'rut',
      status: 'processing',
    });
  });

  it('bootstrap repetido (checkpoint ya existente) no crea uno nuevo — devuelve el que ya había', async () => {
    const { service, repo, checkpoints } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    });
    // createInitial es upsert idempotente: siempre devuelve la misma fila
    // exista o no, sin importar cuántas veces se llame.
    (checkpoints.createInitial as jest.Mock).mockResolvedValue(checkpointRow);

    const first = await service.bootstrap({
      sessionId: 'sess-1',
      actorId: 'actor-1',
    });
    const second = await service.bootstrap({
      sessionId: 'sess-1',
      actorId: 'actor-1',
    });

    expect(first.checkpoint).toEqual(second.checkpoint);
    expect(checkpoints.createInitial).toHaveBeenCalledTimes(2);
  });

  it('handoff.active refleja attention_mode = HUMAN del hilo', async () => {
    const { service, repo, checkpoints } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      threadStatus: 'OPEN',
      attentionMode: 'HUMAN',
    });
    (checkpoints.createInitial as jest.Mock).mockResolvedValue(checkpointRow);

    const result = await service.bootstrap({
      sessionId: 'sess-1',
      actorId: 'actor-1',
    });

    expect(result.handoff).toEqual({ active: true });
  });

  // 2026-08-01, "salida de N8N, datos de contacto y análisis de lead",
  // Frente 3: sección 16.12 reservaba `sex` para resolverse en el handler
  // CREATE_HANDOFF (lado SIMPLIFICA) — necesita el displayName real acá.
  it('facts.displayName viene del repositorio de contacto, acotado por actor+objectType del hilo', async () => {
    const { service, repo, checkpoints } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      objectType: 'WHATSAPP',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    });
    (checkpoints.createInitial as jest.Mock).mockResolvedValue(checkpointRow);
    (repo.findContactDisplayName as jest.Mock).mockResolvedValue('Juan Pérez');

    const result = await service.bootstrap({
      sessionId: 'sess-1',
      actorId: 'actor-1',
    });

    expect(repo.findContactDisplayName).toHaveBeenCalledWith(
      'actor-1',
      'WHATSAPP',
    );
    expect(result.facts.displayName).toBe('Juan Pérez');
  });

  it('facts.displayName es null cuando el repositorio no tiene un nombre real (incluye el placeholder Nuevo, filtrado por el repositorio)', async () => {
    const { service, repo, checkpoints } = makeService();
    (repo.findThreadBySessionId as jest.Mock).mockResolvedValue({
      sessionId: 'sess-1',
      actorExternalId: 'actor-1',
      objectType: 'WHATSAPP',
      threadStatus: 'OPEN',
      attentionMode: 'SIMPLIFICA',
    });
    (checkpoints.createInitial as jest.Mock).mockResolvedValue(checkpointRow);

    const result = await service.bootstrap({
      sessionId: 'sess-1',
      actorId: 'actor-1',
    });

    expect(result.facts.displayName).toBeNull();
  });
});
