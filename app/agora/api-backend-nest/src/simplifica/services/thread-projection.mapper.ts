import { Injectable } from '@nestjs/common';
import { isTerminalCheckpointStatus } from '../constants/checkpoint.constants';

export interface ThreadProjectionInput {
  /** nodeId de la decisión (`decision.nextNode`) — siempre se refleja. */
  nextNode: string;
  /**
   * flowId candidato para este turno, si la decisión lo fija (p.ej. recién
   * clasificado el trámite). `null`/`undefined` si el turno no toca el flujo.
   */
  flowId?: string | null;
  /** status resultante del checkpoint luego de aplicar el patch de este commit. */
  resolvedCheckpointStatus: string;
  /** tipos de las acciones declarativas de esta decisión (sección 4). */
  actionTypes: readonly string[];
}

export interface ThreadProjectionResult {
  /** thread_stage siempre se refleja 1:1 desde nodeId. */
  threadStage: string;
  /**
   * Candidato para thread_flow. No es una asignación directa: se aplica
   * con semántica first-write-wins (solo si thread_flow IS NULL), igual que
   * `setThreadFlowIfNull` en `ThreadControlUseCase` (sección 16.10).
   * `null` = este turno no propone flujo.
   */
  threadFlowCandidate: string | null;
  /** 'CLOSED' si el checkpoint quedó en un status terminal; si no, sin cambio. */
  threadStatus: 'CLOSED' | null;
  /** 'HUMAN' si la decisión incluye CREATE_HANDOFF; si no, sin cambio. */
  attentionMode: 'HUMAN' | null;
}

/**
 * Mapper explícito checkpoint → threads (diseño técnico v3, sección 16.10 /
 * TASK-006): `nodeId → thread_stage`; `flowId → thread_flow`; checkpoint
 * terminal → `thread_status`; `CREATE_HANDOFF → attention_mode = HUMAN`.
 *
 * Función pura y determinista — no decide el flujo, solo refleja un
 * resultado ya decidido por el motor/orquestador que llamó a
 * `POST /simplifica/v1/decisions/commit`. Se ejecuta dentro de la misma
 * transacción que el commit (`SimplificaDecisionCommitRepository`) para que
 * checkpoint y panel nunca diverjan.
 */
@Injectable()
export class ThreadProjectionMapper {
  map(input: ThreadProjectionInput): ThreadProjectionResult {
    return {
      threadStage: input.nextNode,
      threadFlowCandidate: input.flowId ?? null,
      threadStatus: isTerminalCheckpointStatus(input.resolvedCheckpointStatus)
        ? 'CLOSED'
        : null,
      attentionMode: input.actionTypes.includes('CREATE_HANDOFF')
        ? 'HUMAN'
        : null,
    };
  }
}
