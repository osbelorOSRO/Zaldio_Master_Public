import { SettingsRepository } from './settings.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

function makeRepo() {
  const prisma = {
    $queryRawUnsafe: jest.fn(),
    $executeRawUnsafe: jest.fn(),
    lifecycle_transition_rules: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    signal_scoring_rules: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
  } as unknown as PrismaService;

  return {
    repo: new SettingsRepository(prisma),
    prisma: prisma as any,
  };
}

describe('SettingsRepository', () => {
  it('updateThreadAssignmentSettingsRow actualiza id 1 con todos los campos esperados', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.updateThreadAssignmentSettingsRow({
      mode: 'ROUND_ROBIN',
      assignmentScope: 'PHONE',
      allowReassignment: true,
      autoAssignOnHuman: false,
      stickyAssignment: true,
      timezone: 'America/Santiago',
      maxOpenThreadsPerUser: 7,
      queueWarningMinutes: 5,
      queueCriticalMinutes: 15,
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = 1'),
      'ROUND_ROBIN',
      'PHONE',
      true,
      false,
      true,
      'America/Santiago',
      7,
      5,
      15,
    );
  });

  it('listTransitionRules ordena por priority y usa select acotado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.lifecycle_transition_rules.findMany.mockResolvedValue([]);

    await repo.listTransitionRules();

    expect(prisma.lifecycle_transition_rules.findMany).toHaveBeenCalledWith({
      orderBy: { priority: 'asc' },
      select: expect.objectContaining({
        id: true,
        target_state: true,
        score_operator: true,
        score_threshold: true,
      }),
    });
  });

  it('updateSignalScoringRuleDelta actualiza delta y devuelve el select reducido', async () => {
    const { repo, prisma } = makeRepo();
    prisma.signal_scoring_rules.update.mockResolvedValue({ id: '1' });

    await repo.updateSignalScoringRuleDelta('1', 12);

    expect(prisma.signal_scoring_rules.update).toHaveBeenCalledWith({
      where: { id: '1' },
      data: { delta: 12 },
      select: expect.objectContaining({
        id: true,
        signal_type: true,
        delta: true,
      }),
    });
  });

  it('updateTransitionRule actualiza los campos canónicos de transición', async () => {
    const { repo, prisma } = makeRepo();
    prisma.lifecycle_transition_rules.update.mockResolvedValue({
      id: 'rule-1',
    });

    await repo.updateTransitionRule('rule-1', {
      target_state: 'BLOCKED',
      score_operator: 'lt',
      score_threshold: 0,
      required_current_state: null,
      priority: 2,
      is_active: true,
      description: 'Score < 0 → BLOCKED',
    });

    expect(prisma.lifecycle_transition_rules.update).toHaveBeenCalledWith({
      where: { id: 'rule-1' },
      data: {
        target_state: 'BLOCKED',
        score_operator: 'lt',
        score_threshold: 0,
        required_current_state: null,
        priority: 2,
        is_active: true,
        description: 'Score < 0 → BLOCKED',
      },
      select: expect.objectContaining({
        id: true,
        target_state: true,
        score_operator: true,
        score_threshold: true,
      }),
    });
  });

  it('replaceThreadAssignmentSchedule borra primero e inserta cada entry con boolean normalizado', async () => {
    const { repo, prisma } = makeRepo();
    prisma.$executeRawUnsafe.mockResolvedValue(1);

    await repo.replaceThreadAssignmentSchedule([
      {
        weekday: 1,
        start_time: '09:00',
        end_time: '18:00',
        is_enabled: false,
      },
      {
        weekday: 2,
        start_time: '10:00',
        end_time: '19:00',
        is_enabled: true,
      },
    ]);

    expect(prisma.$executeRawUnsafe).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('DELETE FROM thread_assignment_schedule'),
    );
    expect(prisma.$executeRawUnsafe).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('VALUES ($1, $2::time, $3::time, $4, now())'),
      1,
      '09:00',
      '18:00',
      false,
    );
    expect(prisma.$executeRawUnsafe).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('VALUES ($1, $2::time, $3::time, $4, now())'),
      2,
      '10:00',
      '19:00',
      true,
    );
  });
});
