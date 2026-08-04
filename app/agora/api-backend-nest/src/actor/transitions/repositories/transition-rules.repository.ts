import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActorLifecycleState, ScoreOperator } from '../../actor.types';

export type TransitionRuleRow = {
  target_state: ActorLifecycleState;
  score_operator: ScoreOperator | null;
  score_threshold: unknown;
  required_current_state: ActorLifecycleState | null;
};

@Injectable()
export class TransitionRulesRepository {
  findActiveOrderedByPriority(
    tx: Prisma.TransactionClient,
  ): Promise<TransitionRuleRow[]> {
    return tx.$queryRaw<TransitionRuleRow[]>`
      SELECT target_state, score_operator, score_threshold, required_current_state
      FROM lifecycle_transition_rules
      WHERE is_active = true
      ORDER BY priority ASC
    `;
  }
}
