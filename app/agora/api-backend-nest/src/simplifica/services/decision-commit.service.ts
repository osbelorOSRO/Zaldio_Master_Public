import { Injectable } from '@nestjs/common';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import {
  CommitDecisionInput,
  SimplificaDecisionCommitRepository,
} from '../repositories/decision-commit.repository';
import { SimplificaDecisionCommitDto } from '../dto/decision-commit.dto';

export interface DecisionCommitResponse {
  revision: number;
  updatedAt: string;
  idempotent: boolean;
}

/**
 * POST /simplifica/v1/decisions/commit (sección 16.2.1 / TASK-005).
 * Traduce el resultado de la transacción atómica del repositorio al
 * contrato HTTP de la sección 16.8 (sobre de error único).
 */
@Injectable()
export class SimplificaDecisionCommitService {
  constructor(private readonly repo: SimplificaDecisionCommitRepository) {}

  async commit(
    dto: SimplificaDecisionCommitDto,
  ): Promise<DecisionCommitResponse> {
    const input: CommitDecisionInput = {
      sessionId: dto.sessionId,
      expectedRevision: dto.expectedRevision,
      decisionId: dto.decision.decisionId,
      previousNode: dto.decision.previousNode,
      nextNode: dto.decision.nextNode,
      flowId: dto.decision.flowId ?? null,
      events: dto.decision.events ?? [],
      statePatch: dto.decision.statePatch ?? {},
      checkpointPatch: {
        pendingFocusId: dto.checkpointPatch?.pendingFocusId,
        activeEvaluationId: dto.checkpointPatch?.activeEvaluationId,
        status: dto.checkpointPatch?.status,
      },
      actions: (dto.actions ?? []).map((a) => ({
        actionId: a.actionId,
        type: a.type,
        payload: a.payload ?? {},
        idempotencyKey: a.idempotencyKey,
      })),
    };

    const result = await this.repo.commit(input);

    switch (result.outcome) {
      case 'applied':
        return {
          revision: result.revision,
          updatedAt: result.updatedAt.toISOString(),
          idempotent: false,
        };
      case 'idempotent':
        return {
          revision: result.revision,
          updatedAt: result.updatedAt.toISOString(),
          idempotent: true,
        };
      case 'not_found':
        throw new SimplificaDomainException(
          'NOT_FOUND',
          'Checkpoint no encontrado para el sessionId dado',
          { sessionId: dto.sessionId },
        );
      case 'terminal':
        throw new SimplificaDomainException(
          'CHECKPOINT_TERMINAL',
          'El checkpoint ya alcanzó un estado terminal',
          {
            sessionId: dto.sessionId,
            currentStatus: result.currentStatus,
            currentRevision: result.currentRevision,
          },
        );
      case 'conflict':
        throw new SimplificaDomainException(
          'REVISION_CONFLICT',
          'La revisión enviada no coincide con la revisión actual',
          {
            sessionId: dto.sessionId,
            currentRevision: result.currentRevision,
          },
        );
    }
  }
}
