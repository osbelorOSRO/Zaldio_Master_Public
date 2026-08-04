import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CheckpointStatus } from '../constants/checkpoint.constants';
import {
  ThreadProjectionInput,
  ThreadProjectionMapper,
} from '../services/thread-projection.mapper';

export interface CommitActionInput {
  actionId: string;
  type: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string | null;
}

export interface CommitDecisionInput {
  sessionId: string;
  expectedRevision: number;
  decisionId: string;
  previousNode: string;
  nextNode: string;
  flowId?: string | null;
  events: unknown[];
  statePatch: Record<string, unknown>;
  checkpointPatch: {
    pendingFocusId?: string | null;
    activeEvaluationId?: string | null;
    status?: CheckpointStatus;
  };
  actions: CommitActionInput[];
}

export type CommitOutcome =
  | {
      outcome: 'applied';
      revision: number;
      updatedAt: Date;
      threadProjection: {
        threadStage: string;
        threadFlowCandidate: string | null;
        threadStatus: 'CLOSED' | null;
        attentionMode: 'HUMAN' | null;
      };
    }
  | { outcome: 'idempotent'; revision: number; updatedAt: Date }
  | { outcome: 'not_found' }
  | { outcome: 'terminal'; currentStatus: string; currentRevision: number }
  | { outcome: 'conflict'; currentRevision: number };

@Injectable()
export class SimplificaDecisionCommitRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectionMapper: ThreadProjectionMapper,
  ) {}

  /**
   * Commit atómico de decisión (sección 16.2.1 / 8.2). Una única
   * transacción SQL: 1) verifica expectedRevision, 2) inserta el decision
   * record, 3) actualiza checkpoint + revisión, 4) actualiza la proyección
   * de threads, 5) inserta las acciones en outbox. Sin IO externo.
   *
   * Idempotencia: si `decisionId` ya fue commiteado antes, no repite ningún
   * efecto — devuelve el resultado ya persistido (AC: "reintento del mismo
   * decisionId sin duplicación").
   */
  async commit(input: CommitDecisionInput): Promise<CommitOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const already = await tx.$queryRawUnsafe<
        Array<{ revision: number | bigint }>
      >(
        `SELECT 1 FROM simplifica_decisions WHERE decision_id = $1::uuid LIMIT 1`,
        input.decisionId,
      );
      if (already.length > 0) {
        const checkpoint = await this.fetchCheckpoint(tx, input.sessionId);
        if (!checkpoint) return { outcome: 'not_found' };
        return {
          outcome: 'idempotent',
          revision: Number(checkpoint.revision),
          updatedAt: checkpoint.updatedAt,
        };
      }

      const updatedRows = await tx.$queryRawUnsafe<
        Array<{
          revision: number | bigint;
          updated_at: Date;
          status: string;
          actor_id: string;
          flow_id: string;
        }>
      >(
        `
        UPDATE simplifica_checkpoints SET
          node_id = $3,
          flow_id = COALESCE($4, flow_id),
          pending_focus_id = CASE WHEN $5::boolean THEN $6 ELSE pending_focus_id END,
          active_evaluation_id = CASE WHEN $7::boolean THEN $8::uuid ELSE active_evaluation_id END,
          status = COALESCE($9, status),
          updated_at = now(),
          revision = revision + 1
        WHERE session_id = $1
          AND revision = $2
          AND status = 'active'
        RETURNING revision, updated_at, status, actor_id, flow_id
        `,
        input.sessionId,
        input.expectedRevision,
        input.nextNode,
        input.flowId ?? null,
        input.checkpointPatch.pendingFocusId !== undefined,
        input.checkpointPatch.pendingFocusId ?? null,
        input.checkpointPatch.activeEvaluationId !== undefined,
        input.checkpointPatch.activeEvaluationId ?? null,
        input.checkpointPatch.status ?? null,
      );

      if (updatedRows.length === 0) {
        const current = await this.fetchCheckpoint(tx, input.sessionId);
        if (!current) return { outcome: 'not_found' };
        if (current.status !== 'active') {
          return {
            outcome: 'terminal',
            currentStatus: current.status,
            currentRevision: Number(current.revision),
          };
        }
        return {
          outcome: 'conflict',
          currentRevision: Number(current.revision),
        };
      }
      const updated = updatedRows[0];

      const projection = this.projectionMapper.map({
        nextNode: input.nextNode,
        flowId: input.flowId,
        resolvedCheckpointStatus: updated.status,
        actionTypes: input.actions.map((a) => a.type),
      } satisfies ThreadProjectionInput);

      await tx.$executeRawUnsafe(
        `
        INSERT INTO simplifica_decisions (
          decision_id, session_id, previous_node, next_node, revision,
          events, state_patch, checkpoint_patch, thread_projection
        ) VALUES (
          $1::uuid, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb
        )
        `,
        input.decisionId,
        input.sessionId,
        input.previousNode,
        input.nextNode,
        updated.revision,
        JSON.stringify(input.events ?? []),
        JSON.stringify(input.statePatch ?? {}),
        JSON.stringify(input.checkpointPatch ?? {}),
        JSON.stringify(projection),
      );

      await this.applyThreadProjection(tx, input.sessionId, projection);
      await this.applyLeadAnalysisOnTerminal(
        tx,
        input.sessionId,
        updated.status,
        updated.flow_id,
      );

      for (const [sequence, action] of input.actions.entries()) {
        await tx.$executeRawUnsafe(
          `
          INSERT INTO simplifica_outbox (
            action_id, decision_id, session_id, action_type, payload, idempotency_key, sequence
          ) VALUES (
            $1::uuid, $2::uuid, $3, $4, $5::jsonb, $6, $7
          )
          ON CONFLICT (action_id) DO NOTHING
          `,
          action.actionId,
          input.decisionId,
          input.sessionId,
          action.type,
          JSON.stringify(action.payload ?? {}),
          action.idempotencyKey ?? null,
          sequence,
        );
      }

      return {
        outcome: 'applied',
        revision: Number(updated.revision),
        updatedAt: updated.updated_at,
        threadProjection: projection,
      };
    });
  }

  private async fetchCheckpoint(
    tx: Prisma.TransactionClient,
    sessionId: string,
  ): Promise<{
    revision: number | bigint;
    updatedAt: Date;
    status: string;
  } | null> {
    const rows = await tx.$queryRawUnsafe<
      Array<{ revision: number | bigint; updatedAt: Date; status: string }>
    >(
      `SELECT revision, updated_at AS "updatedAt", status FROM simplifica_checkpoints WHERE session_id = $1 LIMIT 1`,
      sessionId,
    );
    return rows[0] ?? null;
  }

  private async applyThreadProjection(
    tx: Prisma.TransactionClient,
    sessionId: string,
    projection: {
      threadStage: string;
      threadFlowCandidate: string | null;
      threadStatus: 'CLOSED' | null;
      attentionMode: 'HUMAN' | null;
    },
  ): Promise<void> {
    await tx.$executeRawUnsafe(
      `UPDATE threads SET thread_stage = $2, updated_at = now() WHERE session_id = $1`,
      sessionId,
      projection.threadStage,
    );

    if (projection.threadFlowCandidate) {
      // Mismo patrón/semántica que setThreadFlowIfNull en ThreadControlUseCase
      // (sección 16.10): solo escribe si thread_flow está NULL, nunca lo pisa.
      await tx.$executeRawUnsafe(
        `UPDATE threads SET thread_flow = $2, updated_at = now()
         WHERE session_id = $1 AND thread_flow IS NULL`,
        sessionId,
        projection.threadFlowCandidate,
      );
    }

    if (projection.threadStatus === 'CLOSED') {
      await tx.$executeRawUnsafe(
        `UPDATE threads SET thread_status = 'CLOSED', closed_at = COALESCE(closed_at, now()), updated_at = now()
         WHERE session_id = $1`,
        sessionId,
      );
    }

    if (projection.attentionMode === 'HUMAN') {
      // queue_entered_at es lo que arranca el reloj de SLA de cola humana
      // (ThreadSlaSchedulerService/QueueSlaProcessor) — sin esto, un hilo
      // que SIMPLIFICA deriva a un humano vía CREATE_HANDOFF nunca dispara
      // el aviso de warning/critical por espera, porque el scheduler no
      // tiene desde cuándo contar. Mismo patrón que
      // ThreadControlUseCase/thread.repository.ts usa para el camino del
      // panel (ensureQueueEnteredAt / updateThreadControlFields):
      // COALESCE para no reiniciar el reloj si ya estaba seteado.
      await tx.$executeRawUnsafe(
        `UPDATE threads SET
           attention_mode = 'HUMAN',
           queue_entered_at = COALESCE(queue_entered_at, now()),
           updated_at = now()
         WHERE session_id = $1`,
        sessionId,
      );
    }
  }

  /**
   * Frente 3 de "salida de N8N, datos de contacto y análisis de lead"
   * (2026-08-01, Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md):
   * backend apoya el análisis de lead — completa `lead_sales_analysis`
   * cuando SIMPLIFICA llega a un estado terminal real, pero NUNCA lo
   * cierra como GANADO (eso es exclusivo del humano en el panel).
   *
   * CORRECCIÓN CRÍTICA (hallazgo en vivo el mismo día, confirmado por el
   * usuario): el hilo ya se cierra en ESTA MISMA transacción
   * (applyThreadProjection, arriba) apenas el checkpoint llega a cualquier
   * estado terminal — sin ninguna guarda que lo impida. Si esta escritura
   * fuera un paso separado después del commit, un hilo podría quedar
   * `CLOSED` sin `lead_sales_analysis` clasificado, y nada lo volvería a
   * tocar. Por eso corre acá, en el mismo `tx`, nunca como llamada HTTP
   * posterior.
   *
   * Dos disparadores únicamente (confirmados por el usuario, el resto de
   * los 7 estados terminales de simplifica_checkpoints — completed,
   * abandoned, out_of_scope, technical_failure — quedan fuera de este
   * mecanismo, sin diseñar):
   *   - 'handed_off' → result=EN_PROCESO (el humano cierra GANADO/PERDIDO
   *     después desde el panel).
   *   - 'cancelled' / 'not_eligible' → result=PERDIDO, con loss_reason.
   *
   * `sex` NO se completa acá — requiere una clasificación por LLM (nunca
   * match de nombres, confirmado por el usuario) que hoy no tiene ninguna
   * infraestructura de cliente LLM en este backend (a diferencia de
   * simplifica-service en Go, que sí tiene su propio cliente OpenAI) —
   * queda como pendiente explícito, no se improvisa acá. `age_range` sí se
   * completa (heurística por RUT, sin IO, ya existente en
   * lead-enrichment.ts — se reimplementa inline porque ese archivo vive en
   * meta-inbox y esta lectura debe ir en el mismo `tx`).
   */
  private async applyLeadAnalysisOnTerminal(
    tx: Prisma.TransactionClient,
    sessionId: string,
    checkpointStatus: string,
    flowId: string,
  ): Promise<void> {
    let result: 'EN_PROCESO' | 'PERDIDO';
    let lossReason: string | null = null;
    if (checkpointStatus === 'handed_off') {
      result = 'EN_PROCESO';
    } else if (
      checkpointStatus === 'cancelled' ||
      checkpointStatus === 'not_eligible'
    ) {
      result = 'PERDIDO';
      lossReason = await this.resolveLossReason(
        tx,
        sessionId,
        checkpointStatus,
      );
    } else {
      return;
    }

    const customerType = CUSTOMER_TYPE_BY_FLOW[flowId] ?? null;

    const contactRows = await tx.$queryRawUnsafe<Array<{ rut: string | null }>>(
      `SELECT c.rut
       FROM meta_inbox_contacts c
       JOIN threads t ON t.actor_external_id = c.actor_external_id AND t.object_type = c.object_type
       WHERE t.session_id = $1
       LIMIT 1`,
      sessionId,
    );
    const ageRange = inferAgeRangeFromRut(contactRows[0]?.rut ?? null);

    await tx.$executeRawUnsafe(
      `INSERT INTO lead_sales_analysis (
         session_id, lead_type, age_range, customer_type, purchase_intent, result, loss_reason, updated_at
       ) VALUES (
         $1, 'LEAD'::lead_type, $2::lead_age_range,
         COALESCE($3, 'NO_DEFINIDO'), COALESCE($4, 'NO_DEFINIDO'),
         $5::lead_result, $6, now()
       )
       ON CONFLICT (session_id) DO UPDATE SET
         lead_type = 'LEAD'::lead_type,
         age_range = CASE
           WHEN lead_sales_analysis.age_range = 'NO_DEFINIDO' THEN EXCLUDED.age_range
           ELSE lead_sales_analysis.age_range
         END,
         customer_type = CASE
           WHEN lead_sales_analysis.customer_type = 'NO_DEFINIDO' THEN EXCLUDED.customer_type
           ELSE lead_sales_analysis.customer_type
         END,
         purchase_intent = CASE
           WHEN lead_sales_analysis.purchase_intent = 'NO_DEFINIDO' THEN EXCLUDED.purchase_intent
           ELSE lead_sales_analysis.purchase_intent
         END,
         -- nunca se pisa un cierre ya hecho por el humano (GANADO/PERDIDO) —
         -- este mecanismo solo avanza desde EN_PROCESO.
         result = CASE
           WHEN lead_sales_analysis.result = 'EN_PROCESO'::lead_result THEN EXCLUDED.result
           ELSE lead_sales_analysis.result
         END,
         loss_reason = CASE
           WHEN lead_sales_analysis.result = 'EN_PROCESO'::lead_result THEN EXCLUDED.loss_reason
           ELSE lead_sales_analysis.loss_reason
         END,
         updated_at = now()`,
      sessionId,
      ageRange,
      customerType,
      flowId,
      result,
      lossReason,
    );
  }

  /**
   * PERDIDO — motivo real de SIMPLIFICA, nunca un bucket genérico
   * inventado: para `not_eligible`, el `reasonCode` real que precheck-service
   * ya produjo (guardado en `commercial_checks.result` desde el Frente 2 de
   * este mismo alcance); para `cancelled`, no hay reasonCode de precheck —
   * el propio TerminalStatus de SIMPLIFICA (`CANCELLED`) ya es el motivo
   * real, no una categoría aparte inventada acá.
   */
  private async resolveLossReason(
    tx: Prisma.TransactionClient,
    sessionId: string,
    checkpointStatus: string,
  ): Promise<string> {
    if (checkpointStatus === 'cancelled') return 'CANCELLED';
    const rows = await tx.$queryRawUnsafe<Array<{ reasonCode: string | null }>>(
      `SELECT result #>> '{decision,reasonCode}' AS "reasonCode"
       FROM commercial_checks
       WHERE session_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      sessionId,
    );
    return rows[0]?.reasonCode ?? 'NOT_ELIGIBLE';
  }
}

/**
 * customer_type derivado del flowId real (12.6.0: ya es Movistar / otra
 * compañía / número nuevo) — nunca una categoría inventada aparte. Los
 * temas recurrentes (chip_activacion/quejas_reclamos/reimpresion_chip) no
 * mapean a ninguna de las 3 categorías de 12.6.0 — quedan sin
 * customer_type (NO_DEFINIDO), no se fuerza un valor que no aplica.
 */
const CUSTOMER_TYPE_BY_FLOW: Record<string, string> = {
  linea_nueva: 'numero_nuevo',
  portabilidad_postpago: 'otra_compania',
  portabilidad_prepago: 'otra_compania',
  salto_prepago: 'ya_movistar',
  cambio_plan: 'ya_movistar',
};

/** Mismo cálculo que meta-inbox/services/lead-enrichment.ts's inferAgeRangeFromRut
 * — reimplementado acá porque esta lectura debe correr dentro del mismo `tx`
 * que el cierre del hilo (import cruzado de módulo no cambia eso; se
 * reimplementa la función pura para no crear una dependencia de módulo
 * solo por una función sin estado). */
function inferAgeRangeFromRut(rut: string | null | undefined): string {
  if (!rut) return 'NO_DEFINIDO';
  const numeric = parseInt(rut.split('-')[0].replace(/\./g, ''), 10);
  if (isNaN(numeric)) return 'NO_DEFINIDO';
  if (numeric < 9_000_000) return 'RANGO_65_PLUS';
  if (numeric < 12_000_000) return 'RANGO_55_64';
  if (numeric < 14_000_000) return 'RANGO_45_54';
  if (numeric < 17_000_000) return 'RANGO_35_44';
  if (numeric < 19_000_000) return 'RANGO_25_34';
  if (numeric < 21_000_000) return 'RANGO_18_24';
  return 'NO_DEFINIDO';
}
