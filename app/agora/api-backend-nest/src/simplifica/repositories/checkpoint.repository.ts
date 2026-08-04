import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  CheckpointStatus,
  isTerminalCheckpointStatus,
} from '../constants/checkpoint.constants';

export type CheckpointRow = {
  checkpointId: string;
  sessionId: string;
  actorId: string;
  flowId: string;
  flowVersion: number;
  nodeId: string;
  revision: number | bigint;
  pendingFocusId: string | null;
  activeEvaluationId: string | null;
  status: string;
  textCatalogVersion: number;
  offerCatalogSnapshot: string;
  promptVersion: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
};

const CHECKPOINT_COLUMNS = `
  checkpoint_id AS "checkpointId",
  session_id AS "sessionId",
  actor_id AS "actorId",
  flow_id AS "flowId",
  flow_version AS "flowVersion",
  node_id AS "nodeId",
  revision,
  pending_focus_id AS "pendingFocusId",
  active_evaluation_id AS "activeEvaluationId",
  status,
  text_catalog_version AS "textCatalogVersion",
  offer_catalog_snapshot AS "offerCatalogSnapshot",
  prompt_version AS "promptVersion",
  schema_version AS "schemaVersion",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export type UpdateCheckpointOutcome =
  | { outcome: 'applied'; row: CheckpointRow }
  | { outcome: 'not_found' }
  | { outcome: 'terminal'; currentStatus: string; currentRevision: number }
  | { outcome: 'conflict'; currentRevision: number };

@Injectable()
export class SimplificaCheckpointRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findBySessionId(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<CheckpointRow | null> {
    const rows = await client.$queryRawUnsafe<CheckpointRow[]>(
      `SELECT ${CHECKPOINT_COLUMNS} FROM simplifica_checkpoints WHERE session_id = $1 LIMIT 1`,
      sessionId,
    );
    return rows[0] ?? null;
  }

  /**
   * Upsert idempotente por session_id (sección 5.1.1: "si no existe
   * checkpoint para ese session_id, lo crea en revision = 0 [...]; si ya
   * existe, lo devuelve tal cual"). Seguro ante llamadas concurrentes: el
   * índice único `simplifica_checkpoints_session_uq` decide un solo ganador,
   * `ON CONFLICT DO NOTHING` + SELECT de respaldo cubre al perdedor.
   */
  async createInitial(
    input: {
      sessionId: string;
      actorId: string;
      flowId: string;
      flowVersion: number;
      nodeId: string;
      textCatalogVersion: number;
      offerCatalogSnapshot: string;
      promptVersion: number;
      schemaVersion: number;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<CheckpointRow> {
    const inserted = await client.$queryRawUnsafe<CheckpointRow[]>(
      `
      INSERT INTO simplifica_checkpoints (
        session_id, actor_id, flow_id, flow_version, node_id,
        text_catalog_version, offer_catalog_snapshot, prompt_version, schema_version
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9
      )
      ON CONFLICT (session_id) DO NOTHING
      RETURNING ${CHECKPOINT_COLUMNS}
      `,
      input.sessionId,
      input.actorId,
      input.flowId,
      input.flowVersion,
      input.nodeId,
      input.textCatalogVersion,
      input.offerCatalogSnapshot,
      input.promptVersion,
      input.schemaVersion,
    );
    if (inserted[0]) return inserted[0];

    const existing = await this.findBySessionId(input.sessionId, client);
    if (!existing) {
      // No debería ocurrir (conflicto sin fila visible en la misma tx),
      // pero evita devolver undefined silenciosamente.
      throw new Error(
        `simplifica_checkpoints: upsert sin fila resultante para session_id=${input.sessionId}`,
      );
    }
    return existing;
  }

  /**
   * Control optimista por `revision` (sección 6.2). Rechaza además
   * transiciones sobre un checkpoint ya terminal (sección 21.2: "un
   * terminal no vuelve a activo sin evento explícito") — el WHERE exige
   * `status = 'active'` salvo cuando el patch no cambia el estado.
   */
  async updateWithExpectedRevision(
    input: {
      sessionId: string;
      expectedRevision: number;
      nodeId?: string;
      flowId?: string;
      pendingFocusId?: string | null;
      activeEvaluationId?: string | null;
      status?: CheckpointStatus;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<UpdateCheckpointOutcome> {
    const rows = await client.$queryRawUnsafe<CheckpointRow[]>(
      `
      UPDATE simplifica_checkpoints SET
        node_id = COALESCE($3, node_id),
        flow_id = COALESCE($4, flow_id),
        pending_focus_id = CASE WHEN $5::boolean THEN $6 ELSE pending_focus_id END,
        active_evaluation_id = CASE WHEN $7::boolean THEN $8::uuid ELSE active_evaluation_id END,
        status = COALESCE($9, status),
        updated_at = now(),
        revision = revision + 1
      WHERE session_id = $1
        AND revision = $2
        AND status = 'active'
      RETURNING ${CHECKPOINT_COLUMNS}
      `,
      input.sessionId,
      input.expectedRevision,
      input.nodeId ?? null,
      input.flowId ?? null,
      input.pendingFocusId !== undefined,
      input.pendingFocusId ?? null,
      input.activeEvaluationId !== undefined,
      input.activeEvaluationId ?? null,
      input.status ?? null,
    );
    if (rows[0]) return { outcome: 'applied', row: rows[0] };

    const current = await this.findBySessionId(input.sessionId, client);
    if (!current) return { outcome: 'not_found' };
    if (isTerminalCheckpointStatus(current.status)) {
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

  /**
   * Libera el gate de entrada (corrección 2026-08-01, ver
   * SimplificaEvaluationCompletionService.ensureCallback y
   * SimplificaCommercialCheckRepository.syncCheckpointActiveEvaluation): se
   * llama en el único punto compartido donde cualquier evaluación de
   * cualquier trámite llega a estado terminal — transversal, no requiere
   * tocar cada check por separado. Sin control de revisión (mismo criterio
   * que syncCheckpointActiveEvaluation): no es una transición del árbol de
   * decisión, es una bandera de infraestructura independiente del flujo.
   */
  async clearInputGate(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE simplifica_checkpoints SET input_gated = false, updated_at = now() WHERE session_id = $1`,
      sessionId,
    );
  }

  /**
   * Cierra un checkpoint fijando un status terminal. Delgado sobre
   * `updateWithExpectedRevision` — valida que el status objetivo sea
   * realmente terminal antes de intentar la escritura.
   */
  async markTerminal(
    input: {
      sessionId: string;
      expectedRevision: number;
      terminalStatus: CheckpointStatus;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<UpdateCheckpointOutcome> {
    if (!isTerminalCheckpointStatus(input.terminalStatus)) {
      throw new Error(
        `markTerminal: '${input.terminalStatus}' no es un status terminal válido`,
      );
    }
    return this.updateWithExpectedRevision(
      {
        sessionId: input.sessionId,
        expectedRevision: input.expectedRevision,
        status: input.terminalStatus,
        activeEvaluationId: null,
      },
      client,
    );
  }

  /**
   * Barrido de reconciliación de evaluaciones (sección 5.2.1): checkpoints
   * activos con evaluación pendiente hace más de `staleAfterMinutes`.
   */
  async findActiveWithStaleEvaluation(
    staleAfterMinutes: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<CheckpointRow[]> {
    return client.$queryRawUnsafe<CheckpointRow[]>(
      `
      SELECT ${CHECKPOINT_COLUMNS} FROM simplifica_checkpoints
      WHERE active_evaluation_id IS NOT NULL
        AND status = 'active'
        AND updated_at < now() - ($1 || ' minutes')::interval
      ORDER BY updated_at ASC
      `,
      staleAfterMinutes,
    );
  }

  /**
   * Checkpoints que todavía referencian una versión de flujo dada (sección
   * 11.3: retención mientras existan hilos activos referenciando la
   * versión) — usado para decidir si una versión puede deprecarse.
   */
  async findReferencingFlowVersion(
    flowId: string,
    flowVersion: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<CheckpointRow[]> {
    return client.$queryRawUnsafe<CheckpointRow[]>(
      `
      SELECT ${CHECKPOINT_COLUMNS} FROM simplifica_checkpoints
      WHERE flow_id = $1 AND flow_version = $2
      `,
      flowId,
      flowVersion,
    );
  }

  /**
   * Checkpoints que todavía referencian una versión de catálogo de textos
   * dada (sección 11.3, extendida a `simplifica_text_catalog` para
   * TASK-055/059) — mismo criterio de retención que
   * `findReferencingFlowVersion`, solo con status = 'active' explícito:
   * la retención (11.3) solo protege hilos activos, no cualquier hilo
   * histórico que alguna vez haya fijado esa versión.
   */
  async findReferencingTextCatalogVersion(
    textCatalogVersion: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<CheckpointRow[]> {
    return client.$queryRawUnsafe<CheckpointRow[]>(
      `
      SELECT ${CHECKPOINT_COLUMNS} FROM simplifica_checkpoints
      WHERE text_catalog_version = $1 AND status = 'active'
      `,
      textCatalogVersion,
    );
  }

  /**
   * Checkpoints que todavía referencian una versión de prompt dada (sección
   * 11.3, extendida a `simplifica_prompt_catalog` para TASK-055/059).
   */
  async findReferencingPromptVersion(
    promptVersion: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<CheckpointRow[]> {
    return client.$queryRawUnsafe<CheckpointRow[]>(
      `
      SELECT ${CHECKPOINT_COLUMNS} FROM simplifica_checkpoints
      WHERE prompt_version = $1 AND status = 'active'
      `,
      promptVersion,
    );
  }

  /**
   * Reasigna `flow_version` de un checkpoint puntual (migración manual,
   * sección 11.4/16.13). Deliberadamente separado de
   * `updateWithExpectedRevision`: es una operación administrativa distinta
   * en semántica (no la ejecuta el motor SIMPLIFICA en respuesta a una
   * decisión de conversación), aunque comparte el mismo control optimista
   * por `revision` y el mismo rechazo de checkpoints terminales.
   */
  async migrateFlowVersion(
    input: {
      sessionId: string;
      expectedRevision: number;
      targetFlowVersion: number;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<UpdateCheckpointOutcome> {
    const rows = await client.$queryRawUnsafe<CheckpointRow[]>(
      `
      UPDATE simplifica_checkpoints SET
        flow_version = $3,
        updated_at = now(),
        revision = revision + 1
      WHERE session_id = $1
        AND revision = $2
        AND status = 'active'
      RETURNING ${CHECKPOINT_COLUMNS}
      `,
      input.sessionId,
      input.expectedRevision,
      input.targetFlowVersion,
    );
    if (rows[0]) return { outcome: 'applied', row: rows[0] };

    const current = await this.findBySessionId(input.sessionId, client);
    if (!current) return { outcome: 'not_found' };
    if (isTerminalCheckpointStatus(current.status)) {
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
}
