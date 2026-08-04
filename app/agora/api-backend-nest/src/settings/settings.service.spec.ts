import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { SettingsRepository } from './repositories/settings.repository';

const mockPrisma = () => ({
  $queryRawUnsafe: jest.fn(),
  $executeRawUnsafe: jest.fn(),
  lifecycle_transition_rules: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  signal_scoring_rules: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
});

const mockCache = () => ({
  del: jest.fn(),
});

const transitionRule = (overrides = {}) => ({
  id: 'rule-1',
  target_state: 'QUALIFIED',
  score_operator: 'gte',
  score_threshold: 50,
  required_current_state: null,
  priority: 1,
  is_active: true,
  description: 'Regla test',
  ...overrides,
});

const signalRule = (overrides = {}) => ({
  id: 'sig-1',
  signal_type: 'MESSAGE_SENT',
  polarity: 'positive',
  delta: 5,
  is_active: true,
  description: 'Señal test',
  ...overrides,
});

describe('SettingsService', () => {
  describe('listTransitionRules', () => {
    it('normaliza NEW como BLOCKED y deja CHURNED como fallback sin umbral', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.lifecycle_transition_rules.findMany.mockResolvedValue([
        transitionRule({
          id: 'qualified-rule',
          target_state: 'QUALIFIED',
          score_operator: 'gte',
          score_threshold: 75,
          priority: 1,
        }),
        transitionRule({
          id: 'legacy-new-rule',
          target_state: 'NEW',
          score_operator: null,
          score_threshold: null,
          priority: 3,
        }),
        transitionRule({
          id: 'churned-rule',
          target_state: 'CHURNED',
          score_operator: 'lt',
          score_threshold: 0,
          priority: 2,
        }),
      ]);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );
      const result = await svc.listTransitionRules();
      expect(result).toEqual([
        expect.objectContaining({
          id: 'qualified-rule',
          target_state: 'QUALIFIED',
          score_operator: 'gte',
          score_threshold: 75,
          priority: 1,
        }),
        expect.objectContaining({
          id: 'legacy-new-rule',
          target_state: 'BLOCKED',
          score_operator: 'lt',
          score_threshold: 0,
          priority: 2,
        }),
        expect.objectContaining({
          id: 'churned-rule',
          target_state: 'CHURNED',
          score_operator: null,
          score_threshold: null,
          priority: 3,
        }),
      ]);
    });
  });

  describe('updateTransitionThreshold', () => {
    it('lanza NotFoundException si la regla no existe', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.lifecycle_transition_rules.findUnique.mockResolvedValue(null);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );
      await expect(
        svc.updateTransitionThreshold('no-existe', 80),
      ).rejects.toThrow(NotFoundException);
    });

    it('actualiza y devuelve la regla', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.lifecycle_transition_rules.findUnique.mockResolvedValue(
        transitionRule(),
      );
      prisma.lifecycle_transition_rules.update.mockResolvedValue(
        transitionRule({ score_threshold: 80 }),
      );
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );
      const result = await svc.updateTransitionThreshold('rule-1', 80);
      expect(result.score_threshold).toBe(80);
      expect(prisma.lifecycle_transition_rules.update).toHaveBeenCalledWith({
        where: { id: 'rule-1' },
        data: expect.objectContaining({
          target_state: 'QUALIFIED',
          score_operator: 'gte',
          score_threshold: 80,
          priority: 1,
        }),
        select: expect.any(Object),
      });
    });

    it('convierte una regla legacy NEW en BLOCKED al editar su umbral', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.lifecycle_transition_rules.findUnique.mockResolvedValue(
        transitionRule({
          id: 'legacy-new-rule',
          target_state: 'NEW',
          score_operator: null,
          score_threshold: null,
          priority: 3,
        }),
      );
      prisma.lifecycle_transition_rules.update.mockResolvedValue(
        transitionRule({
          id: 'legacy-new-rule',
          target_state: 'BLOCKED',
          score_operator: 'lt',
          score_threshold: 0,
          priority: 2,
        }),
      );
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );

      const result = await svc.updateTransitionThreshold('legacy-new-rule', 0);

      expect(result.target_state).toBe('BLOCKED');
      expect(prisma.lifecycle_transition_rules.update).toHaveBeenCalledWith({
        where: { id: 'legacy-new-rule' },
        data: expect.objectContaining({
          target_state: 'BLOCKED',
          score_operator: 'lt',
          score_threshold: 0,
          priority: 2,
        }),
        select: expect.any(Object),
      });
    });

    it('rechaza editar el fallback CHURNED', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.lifecycle_transition_rules.findUnique.mockResolvedValue(
        transitionRule({
          id: 'churned-rule',
          target_state: 'CHURNED',
          score_operator: null,
          score_threshold: null,
          priority: 3,
        }),
      );
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );

      await expect(
        svc.updateTransitionThreshold('churned-rule', 20),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('listSignalScoringRules', () => {
    it('devuelve lista de señales', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.signal_scoring_rules.findMany.mockResolvedValue([signalRule()]);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );
      const result = await svc.listSignalScoringRules();
      expect(result).toHaveLength(1);
      expect(result[0].signal_type).toBe('MESSAGE_SENT');
    });
  });

  describe('updateSignalDelta', () => {
    it('lanza NotFoundException si la señal no existe', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.signal_scoring_rules.findUnique.mockResolvedValue(null);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );
      await expect(svc.updateSignalDelta('no-existe', 10)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('actualiza el delta y devuelve la señal', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.signal_scoring_rules.findUnique.mockResolvedValue(signalRule());
      prisma.signal_scoring_rules.update.mockResolvedValue(
        signalRule({ delta: 10 }),
      );
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );
      const result = await svc.updateSignalDelta('sig-1', 10);
      expect(result.delta).toBe(10);
    });
  });

  describe('thread assignment settings', () => {
    it('devuelve la politica actual', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([
          {
            id: 1,
            mode: 'round_robin',
            assignment_scope: 'by_phone_access',
            allow_reassignment: true,
            auto_assign_on_human: true,
            sticky_assignment: false,
            timezone: 'America/Santiago',
            max_open_threads_per_user: null,
            updated_at: new Date().toISOString(),
          },
        ])
        .mockResolvedValueOnce([]);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );

      const result = await svc.getThreadAssignmentSettings();

      expect(result.mode).toBe('round_robin');
    });

    it('fuerza auto_assign_on_human=false para mode=claim y limpia cache', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([
          {
            id: 1,
            mode: 'round_robin',
            assignment_scope: 'by_phone_access',
            allow_reassignment: true,
            auto_assign_on_human: true,
            sticky_assignment: false,
            timezone: 'America/Santiago',
            max_open_threads_per_user: null,
            queue_warning_minutes: 10,
            queue_critical_minutes: 30,
            updated_at: new Date().toISOString(),
          },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 1,
            mode: 'claim',
            assignment_scope: 'all_agents',
            allow_reassignment: false,
            auto_assign_on_human: false,
            sticky_assignment: true,
            timezone: 'America/Bogota',
            max_open_threads_per_user: 5,
            queue_warning_minutes: 10,
            queue_critical_minutes: 30,
            updated_at: new Date().toISOString(),
          },
        ])
        .mockResolvedValueOnce([
          {
            weekday: 1,
            start_time: '09:00',
            end_time: '18:00',
            is_enabled: true,
          },
        ]);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );

      const result = await svc.updateThreadAssignmentSettings({
        mode: 'claim',
        assignment_scope: 'all_agents',
        allow_reassignment: false,
        auto_assign_on_human: true,
        sticky_assignment: true,
        timezone: 'America/Bogota',
        max_open_threads_per_user: 5,
        schedule: [
          {
            weekday: 1,
            start_time: '09:00',
            end_time: '18:00',
            is_enabled: true,
          },
        ],
      } as any);

      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE thread_assignment_settings'),
        'claim',
        'all_agents',
        false,
        false,
        true,
        'America/Bogota',
        5,
        10,
        30,
      );
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM thread_assignment_schedule'),
      );
      expect(cache.del).toHaveBeenCalledWith('thread:assignment-settings');
      expect(result.auto_assign_on_human).toBe(false);
      expect(result.schedule).toHaveLength(1);
    });

    it('rechaza umbrales invertidos (critical <= warning)', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([
          {
            id: 1,
            mode: 'round_robin',
            assignment_scope: 'by_phone_access',
            allow_reassignment: true,
            auto_assign_on_human: true,
            sticky_assignment: false,
            timezone: 'America/Santiago',
            max_open_threads_per_user: null,
            queue_warning_minutes: 10,
            queue_critical_minutes: 30,
            updated_at: new Date().toISOString(),
          },
        ])
        .mockResolvedValueOnce([]);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );

      await expect(
        svc.updateThreadAssignmentSettings({
          queue_warning_minutes: 30,
          queue_critical_minutes: 15,
        } as any),
      ).rejects.toThrow('queue_critical_minutes');
    });

    it('actualiza umbrales de cola validos', async () => {
      const prisma = mockPrisma();
      const cache = mockCache();
      const baseRow = {
        id: 1,
        mode: 'round_robin',
        assignment_scope: 'by_phone_access',
        allow_reassignment: true,
        auto_assign_on_human: true,
        sticky_assignment: false,
        timezone: 'America/Santiago',
        max_open_threads_per_user: null,
        queue_warning_minutes: 10,
        queue_critical_minutes: 30,
        updated_at: new Date().toISOString(),
      };
      prisma.$queryRawUnsafe
        .mockResolvedValueOnce([baseRow])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { ...baseRow, queue_warning_minutes: 5, queue_critical_minutes: 20 },
        ])
        .mockResolvedValueOnce([]);
      const svc = new SettingsService(
        new SettingsRepository(prisma as any),
        cache as any,
      );

      const result = await svc.updateThreadAssignmentSettings({
        queue_warning_minutes: 5,
        queue_critical_minutes: 20,
      } as any);

      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE thread_assignment_settings'),
        'round_robin',
        'by_phone_access',
        true,
        true,
        false,
        'America/Santiago',
        null,
        5,
        20,
      );
      expect(result.queue_warning_minutes).toBe(5);
      expect(result.queue_critical_minutes).toBe(20);
    });
  });
});
