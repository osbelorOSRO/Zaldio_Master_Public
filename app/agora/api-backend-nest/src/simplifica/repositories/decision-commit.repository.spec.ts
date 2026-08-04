import { PrismaService } from '../../database/prisma/prisma.service';
import { SimplificaDecisionCommitRepository } from './decision-commit.repository';
import { ThreadProjectionMapper } from '../services/thread-projection.mapper';

function makeTx(
  opts: {
    checkpointStatus?: string;
    flowId?: string;
    contactRut?: string | null;
    reasonCode?: string | null;
  } = {},
) {
  const {
    checkpointStatus = 'active',
    flowId = 'linea_nueva',
    contactRut = null,
    reasonCode = null,
  } = opts;
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const tx = {
    $queryRawUnsafe: jest.fn((sql: string, ...params: unknown[]) => {
      calls.push({ sql, params });
      if (sql.includes('FROM simplifica_decisions WHERE decision_id')) {
        return Promise.resolve([]); // no idempotent replay
      }
      if (sql.includes('UPDATE simplifica_checkpoints SET')) {
        return Promise.resolve([
          {
            revision: 2,
            updated_at: new Date('2026-07-28T00:00:00.000Z'),
            status: checkpointStatus,
            actor_id: 'actor-1',
            flow_id: flowId,
          },
        ]);
      }
      if (sql.includes('FROM meta_inbox_contacts')) {
        return Promise.resolve([{ rut: contactRut }]);
      }
      if (sql.includes('FROM commercial_checks')) {
        return Promise.resolve([{ reasonCode }]);
      }
      return Promise.resolve([]);
    }),
    $executeRawUnsafe: jest.fn((sql: string, ...params: unknown[]) => {
      calls.push({ sql, params });
      return Promise.resolve(1);
    }),
  };
  return { tx, calls };
}

function makeRepo(opts?: Parameters<typeof makeTx>[0]) {
  const { tx, calls } = makeTx(opts);
  const prisma = {
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const repo = new SimplificaDecisionCommitRepository(
    prisma,
    new ThreadProjectionMapper(),
  );
  return { repo, calls };
}

const baseInput = {
  sessionId: 'sess-1',
  expectedRevision: 1,
  decisionId: '11111111-1111-1111-1111-111111111111',
  previousNode: 'nodo_anterior',
  nextNode: 'ln_handoff_venta',
  flowId: null,
  events: [],
  statePatch: {},
  checkpointPatch: {},
  actions: [] as Array<{
    actionId: string;
    type: string;
    payload: Record<string, unknown>;
  }>,
};

describe('SimplificaDecisionCommitRepository — proyección de threads', () => {
  it('CREATE_HANDOFF proyecta attention_mode=HUMAN y ADEMÁS setea queue_entered_at (COALESCE, no lo pisa si ya existe)', async () => {
    const { repo, calls } = makeRepo();

    const result = await repo.commit({
      ...baseInput,
      actions: [
        {
          actionId: 'a1',
          type: 'CREATE_HANDOFF',
          payload: {},
        },
      ],
    });

    expect(result).toMatchObject({ outcome: 'applied' });
    if (result.outcome !== 'applied') throw new Error('unreachable');
    expect(result.threadProjection.attentionMode).toBe('HUMAN');

    const humanUpdate = calls.find(
      (c) =>
        c.sql.includes("attention_mode = 'HUMAN'") &&
        c.sql.includes('UPDATE threads'),
    );
    expect(humanUpdate).toBeDefined();
    // El bug real (2026-07-28): este UPDATE solo tocaba attention_mode, sin
    // queue_entered_at — el reloj de SLA de cola humana nunca arrancaba
    // para ningún handoff originado por SIMPLIFICA.
    expect(humanUpdate!.sql).toContain('queue_entered_at');
    expect(humanUpdate!.sql).toContain('COALESCE(queue_entered_at, now())');
  });

  it('una decisión sin CREATE_HANDOFF no toca attention_mode ni queue_entered_at', async () => {
    const { repo, calls } = makeRepo();

    await repo.commit({ ...baseInput, actions: [] });

    const humanUpdate = calls.find((c) =>
      c.sql.includes("attention_mode = 'HUMAN'"),
    );
    expect(humanUpdate).toBeUndefined();
  });
});

// Frente 3 de "salida de N8N, datos de contacto y análisis de lead"
// (2026-08-01): lead_sales_analysis debe escribirse en la MISMA transacción
// que cierra el hilo — nunca un paso separado (ver el propio doc comment de
// applyLeadAnalysisOnTerminal para el hallazgo que motivó esto).
describe('SimplificaDecisionCommitRepository — análisis de lead en terminal', () => {
  it('handed_off inserta lead_sales_analysis con result=EN_PROCESO, lead_type=LEAD, customer_type del flowId', async () => {
    const { repo, calls } = makeRepo({
      checkpointStatus: 'handed_off',
      flowId: 'linea_nueva',
    });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'handed_off' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert).toBeDefined();
    expect(leadInsert!.params).toEqual([
      'sess-1',
      'NO_DEFINIDO', // sin rut de contacto -> age_range no definido
      'numero_nuevo', // linea_nueva -> 12.6.0 "número nuevo"
      'linea_nueva',
      'EN_PROCESO',
      null,
    ]);
  });

  it('cancelled inserta result=PERDIDO con loss_reason=CANCELLED (el propio TerminalStatus, nunca un motivo inventado)', async () => {
    const { repo, calls } = makeRepo({
      checkpointStatus: 'cancelled',
      flowId: 'portabilidad_postpago',
    });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'cancelled' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert!.params).toEqual([
      'sess-1',
      'NO_DEFINIDO',
      'otra_compania',
      'portabilidad_postpago',
      'PERDIDO',
      'CANCELLED',
    ]);
  });

  it('not_eligible inserta result=PERDIDO con el reasonCode real de precheck-service cuando existe', async () => {
    const { repo, calls } = makeRepo({
      checkpointStatus: 'not_eligible',
      flowId: 'portabilidad_prepago',
      reasonCode: 'DEBT',
    });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'not_eligible' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert!.params).toEqual([
      'sess-1',
      'NO_DEFINIDO',
      'otra_compania',
      'portabilidad_prepago',
      'PERDIDO',
      'DEBT',
    ]);
  });

  it('not_eligible sin reasonCode disponible cae a NOT_ELIGIBLE, nunca deja loss_reason vacío', async () => {
    const { repo, calls } = makeRepo({
      checkpointStatus: 'not_eligible',
      flowId: 'portabilidad_prepago',
      reasonCode: null,
    });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'not_eligible' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert!.params[5]).toBe('NOT_ELIGIBLE');
  });

  it('age_range se infiere del RUT real del contacto cuando existe', async () => {
    const { repo, calls } = makeRepo({
      checkpointStatus: 'handed_off',
      flowId: 'salto_prepago',
      contactRut: '12345678-9', // numeric < 14_000_000 -> RANGO_45_54
    });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'handed_off' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert!.params[1]).toBe('RANGO_45_54');
    expect(leadInsert!.params[2]).toBe('ya_movistar'); // salto_prepago -> 12.6.0 "ya es Movistar"
  });

  it('temas recurrentes sin categoría de 12.6.0 (ej. quejas_reclamos) quedan sin customer_type forzado', async () => {
    const { repo, calls } = makeRepo({
      checkpointStatus: 'handed_off',
      flowId: 'quejas_reclamos',
    });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'handed_off' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert!.params[2]).toBeNull();
  });

  it('estados terminales fuera del alcance (out_of_scope) no tocan lead_sales_analysis', async () => {
    const { repo, calls } = makeRepo({ checkpointStatus: 'out_of_scope' });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'out_of_scope' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert).toBeUndefined();
  });

  it('un turno normal (checkpoint sigue active) no toca lead_sales_analysis', async () => {
    const { repo, calls } = makeRepo({ checkpointStatus: 'active' });

    await repo.commit({ ...baseInput });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert).toBeUndefined();
  });

  it('el UPSERT nunca pisa un resultado ya cerrado por el humano (guardado en el propio SQL, no en JS)', async () => {
    const { repo, calls } = makeRepo({
      checkpointStatus: 'handed_off',
      flowId: 'linea_nueva',
    });

    await repo.commit({
      ...baseInput,
      checkpointPatch: { status: 'handed_off' as any },
    });

    const leadInsert = calls.find((c) =>
      c.sql.includes('INTO lead_sales_analysis'),
    );
    expect(leadInsert!.sql).toContain(
      "WHEN lead_sales_analysis.result = 'EN_PROCESO'::lead_result THEN EXCLUDED.result",
    );
    expect(leadInsert!.sql).toContain('ELSE lead_sales_analysis.result');
  });
});
