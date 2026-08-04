import { SimplificaHandoffService } from './handoff.service';
import { SimplificaBootstrapRepository } from '../repositories/bootstrap.repository';
import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import { SimplificaProcessedEventRepository } from '../repositories/processed-event.repository';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import { SimplificaHandoffRequestDto } from '../dto/handoff.dto';

function makeService() {
  const threads = {
    findThreadBySessionId: jest.fn(),
  } as unknown as jest.Mocked<SimplificaBootstrapRepository>;
  const checkpoints = {
    findBySessionId: jest.fn(),
    markTerminal: jest.fn(),
  } as unknown as jest.Mocked<SimplificaCheckpointRepository>;
  const processedEvents = {
    findByEventId: jest.fn(),
    insertIfNew: jest.fn(),
  } as unknown as jest.Mocked<SimplificaProcessedEventRepository>;

  const service = new SimplificaHandoffService(
    threads,
    checkpoints,
    processedEvents,
  );
  return { service, threads, checkpoints, processedEvents };
}

const checkpointRow = {
  checkpointId: 'cp-1',
  sessionId: 'sess-1',
  actorId: 'actor-1',
  flowId: 'sin_clasificar',
  flowVersion: 1,
  nodeId: 'inicio',
  revision: 3,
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

function dto(
  overrides: Partial<SimplificaHandoffRequestDto> = {},
): SimplificaHandoffRequestDto {
  return {
    sessionId: 'sess-1',
    reason: 'EXPLICIT_REQUEST',
    idempotencyKey: 'key-1',
    payload: {
      history: '...',
      summary: 'Trámite portabilidad; Check 1 OK; oferta PLAN_X presentada.',
      validatedSlots: { rut: '11111111-1' },
      currentNode: 'handoff_venta',
      pendingFocus: null,
      offerPresented: { codigo: 'PLAN_X' },
    },
    ...overrides,
  };
}

function activeThread(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: 'sess-1',
    actorExternalId: 'actor-1',
    sourceChannel: 'WHATSAPP',
    threadStatus: 'OPEN',
    threadStage: 'handoff_venta',
    attentionMode: 'HUMAN',
    ...overrides,
  };
}

describe('SimplificaHandoffService', () => {
  it('404 NOT_FOUND si el hilo no existe', async () => {
    const { service, threads } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(null);

    await expect(service.createHandoff(dto())).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('registra handoff solo si el commit ya proyectó HUMAN y thread_stage, y cierra checkpoint handed_off', async () => {
    const { service, threads, checkpoints, processedEvents } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread(),
    );
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue(null);
    (processedEvents.insertIfNew as jest.Mock).mockResolvedValue({
      outcome: 'inserted',
      row: {},
    });
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(checkpointRow);
    (checkpoints.markTerminal as jest.Mock).mockResolvedValue({
      outcome: 'applied',
      row: checkpointRow,
    });

    const res = await service.createHandoff(dto());

    expect(res.status).toBe('created');
    expect(res.handoffId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(processedEvents.insertIfNew).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'handoff:key-1',
        sessionId: 'sess-1',
        outcome: 'applied',
      }),
    );
    expect(checkpoints.markTerminal).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'sess-1',
        expectedRevision: 3,
        terminalStatus: 'handed_off',
      }),
    );
  });

  it('AC "payload completo de handoff": no cierra checkpoint ya terminal (no re-escribe)', async () => {
    const { service, threads, checkpoints, processedEvents } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread(),
    );
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue(null);
    (processedEvents.insertIfNew as jest.Mock).mockResolvedValue({
      outcome: 'inserted',
      row: {},
    });
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue({
      ...checkpointRow,
      status: 'handed_off',
    });

    await service.createHandoff(dto());

    expect(checkpoints.markTerminal).not.toHaveBeenCalled();
  });

  it('409 HANDOFF_PROJECTION_MISSING si el commit todavía no proyectó attention_mode=HUMAN', async () => {
    const { service, threads, checkpoints, processedEvents } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread({ attentionMode: 'SIMPLIFICA' }),
    );
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue(null);

    await expect(service.createHandoff(dto())).rejects.toBeInstanceOf(
      SimplificaDomainException,
    );
    await expect(service.createHandoff(dto())).rejects.toMatchObject({
      code: 'HANDOFF_PROJECTION_MISSING',
      retryable: false,
    });
    expect(processedEvents.findByEventId).toHaveBeenCalledWith('handoff:key-1');
    expect(processedEvents.insertIfNew).not.toHaveBeenCalled();
    expect(checkpoints.markTerminal).not.toHaveBeenCalled();
  });

  it('409 HANDOFF_PROJECTION_MISSING si HUMAN corresponde a otro thread_stage', async () => {
    const { service, threads, processedEvents } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread({ threadStage: 'delegado_humano' }),
    );
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue(null);

    await expect(service.createHandoff(dto())).rejects.toMatchObject({
      code: 'HANDOFF_PROJECTION_MISSING',
      details: expect.objectContaining({
        currentThreadStage: 'delegado_humano',
        expectedThreadStage: 'handoff_venta',
      }),
    });
    expect(processedEvents.findByEventId).toHaveBeenCalledWith('handoff:key-1');
    expect(processedEvents.insertIfNew).not.toHaveBeenCalled();
  });

  it('AC "handoff idempotente": reintento con la MISMA clave devuelve el mismo handoffId y no inserta un segundo evento', async () => {
    const { service, threads, processedEvents, checkpoints } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread(),
    );
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(checkpointRow);
    (checkpoints.markTerminal as jest.Mock).mockResolvedValue({
      outcome: 'applied',
      row: checkpointRow,
    });

    // Primer intento: clave nueva.
    (processedEvents.findByEventId as jest.Mock).mockResolvedValueOnce(null);
    (processedEvents.insertIfNew as jest.Mock).mockResolvedValueOnce({
      outcome: 'inserted',
      row: {},
    });
    const first = await service.createHandoff(dto());

    // Reintento: el ledger ya tiene la clave (replay).
    (processedEvents.findByEventId as jest.Mock).mockResolvedValueOnce({
      eventId: 'handoff:key-1',
      sessionId: 'sess-1',
      commercialCheckId: null,
      processedAt: new Date(),
      outcome: 'applied',
      reason: null,
    });
    const second = await service.createHandoff(dto());

    expect(second.handoffId).toBe(first.handoffId);
    expect(second.status).toBe('created');
    // insertIfNew solo se llamó una vez (primer intento), nunca en el replay.
    expect(processedEvents.insertIfNew).toHaveBeenCalledTimes(1);
  });

  it('replay de clave ya registrada no revalida thread_stage actual del panel', async () => {
    const { service, threads, processedEvents, checkpoints } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread({ threadStage: 'venta_en_panel' }),
    );
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue({
      eventId: 'handoff:key-1',
      sessionId: 'sess-1',
      commercialCheckId: null,
      processedAt: new Date(),
      outcome: 'applied',
      reason: null,
    });
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue({
      ...checkpointRow,
      status: 'handed_off',
    });

    await expect(service.createHandoff(dto())).resolves.toMatchObject({
      status: 'created',
    });
    expect(processedEvents.insertIfNew).not.toHaveBeenCalled();
  });

  it('replay concurrente (misma clave gana la carrera en insertIfNew) → mismo handoffId, sin segundo efecto de creación', async () => {
    const { service, threads, processedEvents, checkpoints } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread(),
    );
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(checkpointRow);
    (checkpoints.markTerminal as jest.Mock).mockResolvedValue({
      outcome: 'applied',
      row: checkpointRow,
    });
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue(null);
    (processedEvents.insertIfNew as jest.Mock).mockResolvedValue({
      outcome: 'duplicate',
    });

    const res = await service.createHandoff(dto());

    expect(res.status).toBe('created');
    expect(res.handoffId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('no rechaza un hilo HUMAN por sí mismo: HUMAN es prerrequisito, no duplicado', async () => {
    const { service, threads, processedEvents, checkpoints } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread({ attentionMode: 'HUMAN' }),
    );
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue(null);
    (processedEvents.insertIfNew as jest.Mock).mockResolvedValue({
      outcome: 'inserted',
      row: {},
    });
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue({
      ...checkpointRow,
      status: 'handed_off',
    });

    await expect(
      service.createHandoff(dto({ idempotencyKey: 'otra-clave' })),
    ).resolves.toMatchObject({ status: 'created' });
    expect(processedEvents.insertIfNew).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: 'handoff:otra-clave' }),
    );
  });

  it('claves distintas producen handoffId distintos (determinismo por clave)', async () => {
    const { service, threads, processedEvents, checkpoints } = makeService();
    (threads.findThreadBySessionId as jest.Mock).mockResolvedValue(
      activeThread(),
    );
    (checkpoints.findBySessionId as jest.Mock).mockResolvedValue(checkpointRow);
    (checkpoints.markTerminal as jest.Mock).mockResolvedValue({
      outcome: 'applied',
      row: checkpointRow,
    });
    (processedEvents.findByEventId as jest.Mock).mockResolvedValue(null);
    (processedEvents.insertIfNew as jest.Mock).mockResolvedValue({
      outcome: 'inserted',
      row: {},
    });

    const a = await service.createHandoff(dto({ idempotencyKey: 'A' }));
    const b = await service.createHandoff(dto({ idempotencyKey: 'B' }));

    expect(a.handoffId).not.toBe(b.handoffId);
  });
});
