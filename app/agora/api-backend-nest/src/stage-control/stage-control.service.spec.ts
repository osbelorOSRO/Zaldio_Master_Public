import { ConflictException } from '@nestjs/common';
import { StageControlService } from './stage-control.service';
import { HistoryRow } from './repositories/stage-control.repository';

const tx = { tx: true };
const dto = {
  current_stage: 'inicio',
  selected_option: 'intencion_ofertas',
  action: 'avanzar' as const,
};

function historyRow(overrides: Partial<HistoryRow> = {}): HistoryRow {
  return {
    id: '10',
    session_id: 'sess-1',
    stage: 'inicio',
    nota: null,
    selected_option: null,
    next_stage: null,
    action: 'avanzar',
    status: 'pendiente',
    created_by: 7,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function makeService() {
  const repo = {
    findThreadExists: jest.fn(),
    findTransitionTemplate: jest.fn(),
    runInTransaction: jest.fn(),
    findThreadStage: jest.fn(),
    findAdvancedTransitionEntry: jest.fn(),
    findPendingEntry: jest.fn(),
    findActiveEntry: jest.fn(),
    updateHistoryAdvance: jest.fn(),
    insertHistoryAdvance: jest.fn(),
    updateThreadStageIfCurrent: jest.fn(),
    setThreadFlowIfNull: jest.fn(),
    insertHistoryPending: jest.fn(),
  };
  const threadService = {
    invalidateThreadCache: jest.fn(),
    getThreadSnapshot: jest.fn(),
    notifyThreadUpsert: jest.fn(),
  };

  repo.findThreadExists.mockResolvedValue([{ session_id: 'sess-1' }]);
  repo.findTransitionTemplate.mockResolvedValue([{ id: 'tpl-1' }]);
  repo.runInTransaction.mockImplementation((cb) => cb(tx));
  repo.findThreadStage.mockResolvedValue([{ thread_stage: 'inicio' }]);
  repo.findAdvancedTransitionEntry.mockResolvedValue([]);
  repo.findPendingEntry.mockResolvedValue([]);
  repo.findActiveEntry.mockResolvedValue([historyRow()]);
  repo.updateHistoryAdvance.mockResolvedValue(undefined);
  repo.insertHistoryAdvance.mockResolvedValue(undefined);
  repo.updateThreadStageIfCurrent.mockResolvedValue(1);
  repo.setThreadFlowIfNull.mockResolvedValue(undefined);
  repo.insertHistoryPending.mockResolvedValue(undefined);
  threadService.invalidateThreadCache.mockResolvedValue(undefined);
  threadService.getThreadSnapshot.mockResolvedValue({ sessionId: 'sess-1' });
  threadService.notifyThreadUpsert.mockResolvedValue(undefined);

  return {
    service: new StageControlService(repo as any, threadService as any),
    repo,
    threadService,
  };
}

describe('StageControlService.advanceStage', () => {
  it('confirma stage, historial, thread_flow y nueva entrada pendiente dentro de una transacción', async () => {
    const { service, repo } = makeService();

    await service.advanceStage('sess-1', dto, 7);

    expect(repo.runInTransaction).toHaveBeenCalledTimes(1);
    expect(repo.findThreadStage).toHaveBeenCalledWith('sess-1', tx);
    expect(repo.updateHistoryAdvance).toHaveBeenCalledWith(
      '10',
      'intencion_ofertas',
      'intencion_ofertas',
      tx,
    );
    expect(repo.updateThreadStageIfCurrent).toHaveBeenCalledWith(
      'sess-1',
      'inicio',
      'intencion_ofertas',
      tx,
    );
    expect(repo.setThreadFlowIfNull).toHaveBeenCalledWith(
      'sess-1',
      'offers_first',
      tx,
    );
    expect(repo.insertHistoryPending).toHaveBeenCalledWith(
      'sess-1',
      'intencion_ofertas',
      7,
      tx,
    );
  });

  it('si falla la creación de historial pendiente, no ejecuta efectos post-commit', async () => {
    const { service, repo, threadService } = makeService();
    repo.insertHistoryPending.mockRejectedValueOnce(new Error('insert failed'));

    await expect(service.advanceStage('sess-1', dto, 7)).rejects.toThrow(
      'insert failed',
    );

    expect(threadService.invalidateThreadCache).not.toHaveBeenCalled();
    expect(threadService.notifyThreadUpsert).not.toHaveBeenCalled();
  });

  it('si falla el update condicional del thread, no crea historial pendiente', async () => {
    const { service, repo } = makeService();
    repo.updateThreadStageIfCurrent.mockResolvedValueOnce(0);

    await expect(service.advanceStage('sess-1', dto, 7)).rejects.toThrow(
      ConflictException,
    );

    expect(repo.insertHistoryPending).not.toHaveBeenCalled();
  });

  it('dos avances desde el mismo stage no pueden confirmar ambos', async () => {
    const { service, repo } = makeService();
    repo.updateThreadStageIfCurrent
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);

    const results = await Promise.allSettled([
      service.advanceStage('sess-1', dto, 7),
      service.advanceStage('sess-1', dto, 7),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });

  it('stage esperado distinto produce conflicto sin escrituras secundarias', async () => {
    const { service, repo } = makeService();
    repo.findThreadStage.mockResolvedValueOnce([{ thread_stage: 'otro' }]);

    await expect(service.advanceStage('sess-1', dto, 7)).rejects.toThrow(
      ConflictException,
    );

    expect(repo.findActiveEntry).not.toHaveBeenCalled();
    expect(repo.updateHistoryAdvance).not.toHaveBeenCalled();
    expect(repo.insertHistoryAdvance).not.toHaveBeenCalled();
    expect(repo.updateThreadStageIfCurrent).not.toHaveBeenCalled();
    expect(repo.insertHistoryPending).not.toHaveBeenCalled();
  });

  it('retry idéntico devuelve resultado existente sin duplicar historial', async () => {
    const { service, repo } = makeService();
    repo.findThreadStage.mockResolvedValueOnce([
      { thread_stage: 'intencion_ofertas' },
    ]);
    repo.findAdvancedTransitionEntry.mockResolvedValueOnce([{ id: '20' }]);
    repo.findPendingEntry.mockResolvedValueOnce([{ id: '21' }]);

    const result = await service.advanceStage('sess-1', dto, 7);

    expect(result.stage_actual).toBe('intencion_ofertas');
    expect(repo.updateHistoryAdvance).not.toHaveBeenCalled();
    expect(repo.insertHistoryAdvance).not.toHaveBeenCalled();
    expect(repo.updateThreadStageIfCurrent).not.toHaveBeenCalled();
    expect(repo.insertHistoryPending).not.toHaveBeenCalled();
  });

  it('la clave de retry/idempotencia usa datos de negocio estables', async () => {
    const { service, repo } = makeService();
    repo.findThreadStage.mockResolvedValueOnce([
      { thread_stage: 'intencion_ofertas' },
    ]);
    repo.findAdvancedTransitionEntry.mockResolvedValueOnce([{ id: '20' }]);
    repo.findPendingEntry.mockResolvedValueOnce([{ id: '21' }]);

    await service.advanceStage('sess-1', dto, 7);

    expect(repo.findAdvancedTransitionEntry).toHaveBeenCalledWith(
      'sess-1',
      'inicio',
      'intencion_ofertas',
      'intencion_ofertas',
      tx,
    );
  });

  it('thread_flow se inicializa una sola vez mediante setThreadFlowIfNull', async () => {
    const { service, repo } = makeService();

    await service.advanceStage('sess-1', dto, 7);

    expect(repo.setThreadFlowIfNull).toHaveBeenCalledTimes(1);
    expect(repo.setThreadFlowIfNull).toHaveBeenCalledWith(
      'sess-1',
      'offers_first',
      tx,
    );
  });

  it('no intenta inicializar thread_flow si el stage no dispara flujo', async () => {
    const { service, repo } = makeService();
    const noFlowDto = {
      current_stage: 'inicio',
      selected_option: 'otro_stage',
      action: 'avanzar' as const,
    };

    await service.advanceStage('sess-1', noFlowDto, 7);

    expect(repo.setThreadFlowIfNull).not.toHaveBeenCalled();
  });

  it('cache y websocket se ejecutan solo después del commit', async () => {
    const { service, repo, threadService } = makeService();
    repo.runInTransaction.mockImplementationOnce(async (cb) => {
      const result = await cb(tx);
      expect(threadService.invalidateThreadCache).not.toHaveBeenCalled();
      expect(threadService.notifyThreadUpsert).not.toHaveBeenCalled();
      return result;
    });

    await service.advanceStage('sess-1', dto, 7);

    expect(threadService.invalidateThreadCache).toHaveBeenCalledWith('sess-1');
    expect(threadService.getThreadSnapshot).toHaveBeenCalledWith('sess-1');
    expect(threadService.notifyThreadUpsert).toHaveBeenCalledWith({
      sessionId: 'sess-1',
    });
  });

  it('fallo async de WebSocket no revierte ni falla la transición DB', async () => {
    const { service, repo, threadService } = makeService();
    threadService.notifyThreadUpsert.mockRejectedValueOnce(
      new Error('ws down'),
    );

    await expect(service.advanceStage('sess-1', dto, 7)).resolves.toEqual(
      expect.objectContaining({ ok: true }),
    );

    expect(repo.insertHistoryPending).toHaveBeenCalled();
  });
});
