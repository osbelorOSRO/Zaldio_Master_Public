import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActorLifecycleState, ScoreOperator } from '../actor.types';
import { TransitionRulesRepository } from './repositories/transition-rules.repository';

@Injectable()
export class TransitionRulesService {
  private readonly logger = new Logger(TransitionRulesService.name);

  constructor(private readonly repo: TransitionRulesRepository) {}

  async resolveNextState(
    tx: Prisma.TransactionClient,
    score: number,
    currentState: ActorLifecycleState,
  ): Promise<ActorLifecycleState | null> {
    const rules = await this.repo.findActiveOrderedByPriority(tx);
    if (rules.length === 0) {
      this.logger.log(
        `FLOW[TRANSITION] no_rule_matched score=${score} currentState=${currentState}`,
      );
      return null;
    }

    const qualifiedRule = rules.find(
      (rule) =>
        rule.target_state === ActorLifecycleState.QUALIFIED &&
        this.currentStateMatches(rule.required_current_state, currentState),
    );
    if (
      qualifiedRule &&
      qualifiedRule.score_threshold !== null &&
      this.scoreMatches(
        score,
        ScoreOperator.GTE,
        Number(qualifiedRule.score_threshold),
      )
    ) {
      return ActorLifecycleState.QUALIFIED;
    }

    const blockedRule =
      rules.find(
        (rule) =>
          rule.target_state === ActorLifecycleState.BLOCKED &&
          this.currentStateMatches(rule.required_current_state, currentState),
      ) ??
      rules.find(
        (rule) =>
          rule.target_state === ActorLifecycleState.NEW &&
          this.currentStateMatches(rule.required_current_state, currentState),
      );
    if (
      blockedRule &&
      this.scoreMatches(
        score,
        ScoreOperator.LT,
        Number(blockedRule.score_threshold ?? 0),
      )
    ) {
      return ActorLifecycleState.BLOCKED;
    }

    this.logger.log(
      `FLOW[TRANSITION] fallback_churned score=${score} currentState=${currentState}`,
    );
    return ActorLifecycleState.CHURNED;
  }

  private currentStateMatches(
    requiredCurrentState: ActorLifecycleState | null,
    currentState: ActorLifecycleState,
  ): boolean {
    return !requiredCurrentState || requiredCurrentState === currentState;
  }

  private scoreMatches(
    score: number,
    operator: ScoreOperator,
    threshold: number,
  ): boolean {
    switch (operator) {
      case ScoreOperator.LT:
        return score < threshold;
      case ScoreOperator.LTE:
        return score <= threshold;
      case ScoreOperator.GT:
        return score > threshold;
      case ScoreOperator.GTE:
        return score >= threshold;
      case ScoreOperator.EQ:
        return score === threshold;
    }
  }
}
