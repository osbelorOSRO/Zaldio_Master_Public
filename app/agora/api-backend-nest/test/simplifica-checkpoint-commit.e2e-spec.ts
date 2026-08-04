import { config as loadDotenv } from 'dotenv';
loadDotenv();

import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { SimplificaCheckpointRepository } from '../src/simplifica/repositories/checkpoint.repository';
import { SimplificaDecisionCommitRepository } from '../src/simplifica/repositories/decision-commit.repository';
import { ThreadProjectionMapper } from '../src/simplifica/services/thread-projection.mapper';

/**
 * Integración contra BD real (dev.local1, accesible en localhost:5432 al
 * momento de escribir este test). Cubre lo que un mock no puede probar de
 * verdad: unicidad real de simplifica_checkpoints.session_id bajo
 * concurrencia, optimistic locking real vía UPDATE...WHERE revision=$2, e
 * idempotencia/rollback reales de la transacción de commit (TASK-003/005).
 */
describe('SIMPLIFICA checkpoint + decisions/commit (integración BD real)', () => {
  let prisma: PrismaService;
  let checkpoints: SimplificaCheckpointRepository;
  let commitRepo: SimplificaDecisionCommitRepository;
  const sessionId = `e2e-simplifica-${randomUUID()}`;
  const actorId = `e2e-actor-${sessionId}`;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService(process.env as any));
    await prisma.onModuleInit();
    checkpoints = new SimplificaCheckpointRepository(prisma);
    commitRepo = new SimplificaDecisionCommitRepository(
      prisma,
      new ThreadProjectionMapper(),
    );

    await prisma.threads.create({
      data: {
        session_id: sessionId,
        actor_external_id: actorId,
        object_type: 'WHATSAPP',
        thread_status: 'OPEN',
        attention_mode: 'SIMPLIFICA',
      },
    });
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_outbox WHERE session_id = $1',
      sessionId,
    );
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_decisions WHERE session_id = $1',
      sessionId,
    );
    await prisma.$executeRawUnsafe(
      'DELETE FROM simplifica_checkpoints WHERE session_id = $1',
      sessionId,
    );
    await prisma.threads.delete({ where: { session_id: sessionId } });
    await prisma.$disconnect();
  });

  it('createInitial concurrente crea un solo checkpoint (unicidad real de session_id)', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        checkpoints.createInitial({
          sessionId,
          actorId,
          flowId: 'sin_clasificar',
          flowVersion: 1,
          nodeId: 'inicio',
          textCatalogVersion: 1,
          offerCatalogSnapshot: 'sha256:e2e',
          promptVersion: 1,
          schemaVersion: 1,
        }),
      ),
    );
    const ids = new Set(results.map((r) => r.checkpointId));
    expect(ids.size).toBe(1);

    const rows = await prisma.$queryRawUnsafe<Array<{ c: number }>>(
      'SELECT count(*)::int as c FROM simplifica_checkpoints WHERE session_id = $1',
      sessionId,
    );
    expect(rows[0].c).toBe(1);
  });

  it('dos commits concurrentes con la misma expectedRevision producen un solo ganador', async () => {
    const results = await Promise.all([
      commitRepo.commit({
        sessionId,
        expectedRevision: 0,
        decisionId: randomUUID(),
        previousNode: 'inicio',
        nextNode: 'rama_a',
        events: [],
        statePatch: {},
        checkpointPatch: {},
        actions: [],
      }),
      commitRepo.commit({
        sessionId,
        expectedRevision: 0,
        decisionId: randomUUID(),
        previousNode: 'inicio',
        nextNode: 'rama_b',
        events: [],
        statePatch: {},
        checkpointPatch: {},
        actions: [],
      }),
    ]);

    const applied = results.filter((r) => r.outcome === 'applied');
    const conflicted = results.filter((r) => r.outcome === 'conflict');
    expect(applied).toHaveLength(1);
    expect(conflicted).toHaveLength(1);
  });

  it('reintentar el mismo decisionId no duplica el registro en outbox (idempotencia)', async () => {
    const decisionId = randomUUID();
    const current = await checkpoints.findBySessionId(sessionId);
    const actionId = randomUUID();
    const request = {
      sessionId,
      expectedRevision: Number(current!.revision),
      decisionId,
      previousNode: current!.nodeId,
      nextNode: 'rut.capture',
      events: [],
      statePatch: {},
      checkpointPatch: {},
      actions: [{ actionId, type: 'SEND_TEXT', payload: { text: 'hola' } }],
    };

    const first = await commitRepo.commit(request);
    expect(first.outcome).toBe('applied');

    const second = await commitRepo.commit(request);
    expect(second.outcome).toBe('idempotent');
    if (first.outcome === 'applied' && second.outcome === 'idempotent') {
      expect(second.revision).toBe(first.revision);
    }

    const outboxRows = await prisma.$queryRawUnsafe<Array<{ c: number }>>(
      'SELECT count(*)::int as c FROM simplifica_outbox WHERE decision_id = $1',
      decisionId,
    );
    expect(outboxRows[0].c).toBe(1);
  });

  it('una revisión vieja devuelve conflict con la revisión real', async () => {
    const current = await checkpoints.findBySessionId(sessionId);
    const result = await commitRepo.commit({
      sessionId,
      expectedRevision: 0, // ya avanzó en los tests anteriores — necesariamente vieja acá
      decisionId: randomUUID(),
      previousNode: 'x',
      nextNode: 'y',
      events: [],
      statePatch: {},
      checkpointPatch: {},
      actions: [],
    });
    expect(result.outcome).toBe('conflict');
    if (result.outcome === 'conflict') {
      expect(result.currentRevision).toBe(Number(current!.revision));
    }
  });

  it('rollback: un status de checkpoint inválido revierte toda la transacción, el checkpoint no avanza', async () => {
    const before = await checkpoints.findBySessionId(sessionId);

    await expect(
      commitRepo.commit({
        sessionId,
        expectedRevision: Number(before!.revision),
        decisionId: randomUUID(),
        previousNode: before!.nodeId,
        nextNode: 'z',
        events: [],
        statePatch: {},
        // Viola el CHECK constraint de simplifica_checkpoints.status —
        // debe abortar toda la transacción (ninguna fila de
        // simplifica_decisions/outbox debe quedar persistida).
        checkpointPatch: { status: 'ESTADO_INVENTADO' as any },
        actions: [{ actionId: randomUUID(), type: 'SEND_TEXT', payload: {} }],
      }),
    ).rejects.toThrow();

    const after = await checkpoints.findBySessionId(sessionId);
    expect(Number(after!.revision)).toBe(Number(before!.revision));
    expect(after!.status).toBe('active');
  });
});
