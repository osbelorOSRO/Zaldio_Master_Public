import { TransitionRulesService } from './transition-rules.service';
import { ActorLifecycleState, ScoreOperator } from '../actor.types';

function buildRepo(rules: any[]) {
  return {
    findActiveOrderedByPriority: jest.fn().mockResolvedValue(rules),
  } as any;
}

function buildService(rules: any[]) {
  return new TransitionRulesService(buildRepo(rules));
}

const TX = {} as any;

describe('TransitionRulesService', () => {
  describe('resolveNextState', () => {
    it('devuelve null cuando no hay reglas activas', async () => {
      const svc = buildService([]);

      const result = await svc.resolveNextState(
        TX,
        50,
        ActorLifecycleState.NEW,
      );

      expect(result).toBeNull();
    });

    it('devuelve QUALIFIED cuando el score alcanza el umbral alto', async () => {
      const svc = buildService([
        {
          target_state: 'QUALIFIED',
          score_operator: 'gte',
          score_threshold: '75',
          required_current_state: null,
        },
        {
          target_state: 'CHURNED',
          score_operator: null,
          score_threshold: null,
          required_current_state: null,
        },
      ]);

      const result = await svc.resolveNextState(
        TX,
        80,
        ActorLifecycleState.NEW,
      );

      expect(result).toBe(ActorLifecycleState.QUALIFIED);
    });

    it('normaliza una regla legacy NEW como BLOCKED para score negativo', async () => {
      const svc = buildService([
        {
          target_state: 'QUALIFIED',
          score_operator: ScoreOperator.GTE,
          score_threshold: '75',
          required_current_state: null,
        },
        {
          target_state: 'NEW',
          score_operator: null,
          score_threshold: null,
          required_current_state: null,
        },
        {
          target_state: 'CHURNED',
          score_operator: ScoreOperator.LT,
          score_threshold: '0',
          required_current_state: null,
        },
      ]);

      const result = await svc.resolveNextState(
        TX,
        -10,
        ActorLifecycleState.NEW,
      );

      expect(result).toBe(ActorLifecycleState.BLOCKED);
    });

    it('usa CHURNED como fallback para score no terminal restante', async () => {
      const svc = buildService([
        {
          target_state: 'QUALIFIED',
          score_operator: ScoreOperator.GTE,
          score_threshold: '75',
          required_current_state: null,
        },
        {
          target_state: 'BLOCKED',
          score_operator: ScoreOperator.LT,
          score_threshold: '0',
          required_current_state: null,
        },
        {
          target_state: 'CHURNED',
          score_operator: null,
          score_threshold: null,
          required_current_state: null,
        },
      ]);

      const result = await svc.resolveNextState(
        TX,
        20,
        ActorLifecycleState.NEW,
      );

      expect(result).toBe(ActorLifecycleState.CHURNED);
    });

    it('respeta required_current_state cuando la regla calificada lo define', async () => {
      const svc = buildService([
        {
          target_state: 'QUALIFIED',
          score_operator: ScoreOperator.GTE,
          score_threshold: '75',
          required_current_state: 'CHURNED',
        },
        {
          target_state: 'BLOCKED',
          score_operator: ScoreOperator.LT,
          score_threshold: '0',
          required_current_state: null,
        },
        {
          target_state: 'CHURNED',
          score_operator: null,
          score_threshold: null,
          required_current_state: null,
        },
      ]);

      expect(await svc.resolveNextState(TX, 80, ActorLifecycleState.NEW)).toBe(
        ActorLifecycleState.CHURNED,
      );
      expect(
        await svc.resolveNextState(TX, 80, ActorLifecycleState.CHURNED),
      ).toBe(ActorLifecycleState.QUALIFIED);
    });
  });
});
