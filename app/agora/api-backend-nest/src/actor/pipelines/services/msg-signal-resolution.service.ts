import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Prisma } from '@prisma/client';
import { ActorScoringService } from '../../scoring/actor-scoring.service';
import { Q_ACTOR_TRANSITIONS } from '../../../queues/queues.constants';
import { MsgDelegationCompletionRepository } from '../repositories/msg-delegation-completion.repository';
import { SignalClassificationResult } from '../interfaces/signal-classification-gateway.interface';

@Injectable()
export class MsgSignalResolutionService {
  private readonly logger = new Logger(MsgSignalResolutionService.name);

  constructor(
    private readonly repo: MsgDelegationCompletionRepository,
    private readonly scoring: ActorScoringService,
    @InjectQueue(Q_ACTOR_TRANSITIONS) private readonly transitionsQueue: Queue,
  ) {}

  async resolve(input: {
    externalEventId: string;
    actorExternalId: string;
    result: SignalClassificationResult;
    metadata?: Record<string, unknown>;
  }) {
    const hasSignal = input.result.hasSignal === true;
    const signalType = input.result.signalType?.trim() || null;
    const metadata = {
      hasSignal,
      reason: input.result.reason ?? null,
      confidence: input.result.confidence ?? null,
      polarity: input.result.polarity ?? null,
      userText: input.result.userText ?? null,
      ...(input.metadata || {}),
    };

    if (!hasSignal || !signalType) {
      this.logger.log(
        `FLOW[SIGNAL] no_signal externalEventId=${input.externalEventId}`,
      );
      return {
        accepted: true,
        finalizedInline: true,
        hasSignal: false,
        transitionEnqueued: false,
      };
    }

    const decision = await this.repo.runInTransaction(async (tx) => {
      const lifecycle = await this.scoring.getLifecycleState(
        tx,
        input.actorExternalId,
      );
      const resolvedDelta = await this.resolveDeltaForSignal(tx, signalType);

      const scoringResult = lifecycle.isTerminal
        ? { inserted: false }
        : await this.scoring.applyDeltaIfNew(tx, {
            actorExternalId: input.actorExternalId,
            externalEventId: input.externalEventId,
            delta: resolvedDelta,
            signalType,
            metadata: {
              ...metadata,
              resolvedDelta,
              scoringRuleSource: 'signal_scoring_rules',
              source: 'rag.inline',
            },
          });

      return {
        shouldEnqueueTransition:
          !lifecycle.isTerminal && scoringResult.inserted,
        lifecycleState: lifecycle.state,
        isTerminal: lifecycle.isTerminal,
        insertedScore: scoringResult.inserted,
        resolvedDelta,
        signalType,
      };
    });

    if (decision.shouldEnqueueTransition) {
      await this.transitionsQueue.add(
        'actor.transition.evaluate',
        {
          actorExternalId: input.actorExternalId,
          triggerExternalEventId: input.externalEventId,
        },
        { jobId: `tr_${input.externalEventId}` },
      );
    }

    this.logger.log(
      `FLOW[SIGNAL] resolved externalEventId=${input.externalEventId} signalType=${signalType} ` +
        `delta=${decision.resolvedDelta} insertedScore=${decision.insertedScore} terminal=${decision.isTerminal} ` +
        `transitionEnqueued=${decision.shouldEnqueueTransition}`,
    );

    return {
      accepted: true,
      finalizedInline: true,
      hasSignal: true,
      signalType,
      transitionEnqueued: decision.shouldEnqueueTransition,
      insertedScore: decision.insertedScore,
      isTerminal: decision.isTerminal,
      lifecycleState: decision.lifecycleState,
      metadata: {
        ...metadata,
        resolvedDelta: decision.resolvedDelta,
      },
    };
  }

  private async resolveDeltaForSignal(
    tx: Prisma.TransactionClient,
    signalType: string,
  ): Promise<string> {
    try {
      const rows = await this.repo.findScoringRuleDelta(tx, signalType);

      if (!rows.length) {
        this.logger.warn(
          `FLOW[SCORING] rule_not_found signalType=${signalType}, fallback_delta=0`,
        );
        return '0';
      }

      const raw = rows[0].delta;
      const value = typeof raw === 'number' ? raw : Number(raw);

      if (!Number.isFinite(value)) {
        this.logger.warn(
          `FLOW[SCORING] invalid_delta signalType=${signalType}, raw=${String(raw)}, fallback_delta=0`,
        );
        return '0';
      }

      return value.toString();
    } catch (error) {
      this.logger.warn(
        `FLOW[SCORING] rule_lookup_error signalType=${signalType}, fallback_delta=0, error=${error instanceof Error ? error.message : String(error)}`,
      );
      return '0';
    }
  }
}
