import { DelegationGateRepository } from './delegation-gate.repository';

function makeTx() {
  return {
    $queryRawUnsafe: jest.fn(),
    actor_lifecycle: {
      findFirst: jest.fn(),
    },
    threads: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  } as any;
}

describe('DelegationGateRepository', () => {
  it('findLatestLifecycleState busca el ultimo estado por occurred_at desc', async () => {
    const repo = new DelegationGateRepository();
    const tx = makeTx();
    tx.actor_lifecycle.findFirst.mockResolvedValue(null);

    await repo.findLatestLifecycleState(tx, 'actor-1');

    expect(tx.actor_lifecycle.findFirst).toHaveBeenCalledWith({
      where: { actor_external_id: 'actor-1' },
      orderBy: { occurred_at: 'desc' },
      select: { state: true },
    });
  });

  it('findThreadForControl filtra actor+objectType, hace LEFT JOIN con simplifica_checkpoints y devuelve null sin filas', async () => {
    const repo = new DelegationGateRepository();
    const tx = makeTx();
    tx.$queryRawUnsafe.mockResolvedValue([]);

    const result = await repo.findThreadForControl(tx, 'actor-2', 'WHATSAPP');

    expect(result).toBeNull();
    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LEFT JOIN simplifica_checkpoints cp'),
      'actor-2',
      'WHATSAPP',
    );
    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'WHERE t.actor_external_id = $1 AND t.object_type = $2',
      ),
      'actor-2',
      'WHATSAPP',
    );
  });

  it('findThreadForControl normaliza simplifica_input_gated null -> false', async () => {
    const repo = new DelegationGateRepository();
    const tx = makeTx();
    tx.$queryRawUnsafe.mockResolvedValue([
      {
        session_id: 'sess-2',
        thread_status: 'OPEN',
        attention_mode: 'SIMPLIFICA',
        thread_stage: 'clasificacion',
        awaiting_first_incoming_delegate: false,
        simplifica_input_gated: null,
      },
    ]);

    const result = await repo.findThreadForControl(tx, 'actor-2', 'WHATSAPP');

    expect(result?.simplifica_input_gated).toBe(false);
  });

  it('findThreadForControl propaga simplifica_input_gated true', async () => {
    const repo = new DelegationGateRepository();
    const tx = makeTx();
    tx.$queryRawUnsafe.mockResolvedValue([
      {
        session_id: 'sess-3',
        thread_status: 'OPEN',
        attention_mode: 'SIMPLIFICA',
        thread_stage: 'salto_wait_check1',
        awaiting_first_incoming_delegate: false,
        simplifica_input_gated: true,
      },
    ]);

    const result = await repo.findThreadForControl(tx, 'actor-3', 'WHATSAPP');

    expect(result?.simplifica_input_gated).toBe(true);
  });

  it('clearAwaitingFirstIncomingDelegate apaga el flag y toca updated_at', async () => {
    const repo = new DelegationGateRepository();
    const tx = makeTx();
    tx.threads.update.mockResolvedValue({});

    await repo.clearAwaitingFirstIncomingDelegate(tx, 'sess-1');

    expect(tx.threads.update).toHaveBeenCalledWith({
      where: { session_id: 'sess-1' },
      data: {
        awaiting_first_incoming_delegate: false,
        updated_at: expect.any(Date),
      },
    });
  });

  it('findThreadDelegationRow usa LATERAL, fallback Nuevo y session_id parametrizado', async () => {
    const repo = new DelegationGateRepository();
    const tx = makeTx();
    tx.$queryRawUnsafe.mockResolvedValue([]);

    await repo.findThreadDelegationRow(tx, 'sess-9');

    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        'COALESCE(c.display_name, \'Nuevo\') AS "displayName"',
      ),
      'sess-9',
    );
    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('LEFT JOIN LATERAL'),
      'sess-9',
    );
    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE t.session_id = $1'),
      'sess-9',
    );
  });
});
