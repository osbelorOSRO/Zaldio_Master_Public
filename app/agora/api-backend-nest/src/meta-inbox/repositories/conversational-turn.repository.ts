import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export type CommercialCheckRow = {
  commercialCheckId: string;
  sessionId: string;
  checkType: 'rut' | 'lineas';
  subject: unknown;
  precheckJobId: string | null;
  status: string | null;
  stageActual: string;
  nuevoStage: string | null;
  operationMode: string | null;
  result: unknown;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  outboxEventId?: string | null;
};

export type ConversationMemorySnapshotRow = {
  sessionId: string;
  revision: number | bigint;
  activeGoal: unknown;
  knownData: unknown;
  openQuestions: unknown;
  resolvedQuestions: unknown;
  doNotAsk: unknown;
  activeMenu: unknown;
  pendingOperation: unknown;
  lastResolutionId: string | null;
  updatedAt: Date;
};

@Injectable()
export class ConversationalTurnRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  async createCommercialCheck(input: {
    sessionId: string;
    checkType: 'rut' | 'lineas';
    subject: Record<string, unknown>;
    stageActual: string;
    idempotencyKey?: string | null;
    operationMode?: string | null;
  }): Promise<CommercialCheckRow> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      INSERT INTO commercial_checks (
        session_id, check_type, subject, stage_actual, idempotency_key, operation_mode
      ) VALUES (
        $1, $2, $3::jsonb, $4, $5, $6
      )
      ON CONFLICT (idempotency_key)
      WHERE (idempotency_key IS NOT NULL)
      DO UPDATE SET updated_at = commercial_checks.updated_at
      RETURNING
        commercial_check_id AS "commercialCheckId",
        session_id AS "sessionId",
        check_type AS "checkType",
        subject,
        precheck_job_id AS "precheckJobId",
        status,
        stage_actual AS "stageActual",
        nuevo_stage AS "nuevoStage",
        operation_mode AS "operationMode",
        result,
        created_at AS "createdAt",
        updated_at AS "updatedAt",
        completed_at AS "completedAt"
      `,
      input.sessionId,
      input.checkType,
      JSON.stringify(input.subject),
      input.stageActual,
      input.idempotencyKey ?? null,
      input.operationMode ?? null,
    );
    return rows[0];
  }

  async updateCommercialCheck(
    commercialCheckId: string,
    input: {
      precheckJobId?: string | null;
      status?: string | null;
      nuevoStage?: string | null;
      result?: Record<string, unknown> | null;
    },
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      WITH previous AS MATERIALIZED (
        SELECT status
        FROM commercial_checks
        WHERE commercial_check_id = $1::uuid
        FOR UPDATE
      ), updated AS (
        UPDATE commercial_checks AS check_row
        SET
          precheck_job_id = COALESCE($2, check_row.precheck_job_id),
          status = COALESCE($3, check_row.status),
          nuevo_stage = CASE WHEN $4::text IS NULL THEN check_row.nuevo_stage ELSE $4 END,
          result = CASE WHEN $5::jsonb IS NULL THEN check_row.result ELSE $5::jsonb END,
          completed_at = CASE WHEN $3 IN ('completed', 'error', 'timeout') THEN COALESCE(check_row.completed_at, now()) ELSE check_row.completed_at END,
          updated_at = now()
        FROM previous
        WHERE check_row.commercial_check_id = $1::uuid
        RETURNING check_row.*, previous.status AS previous_status
      ), candidate AS (
        SELECT gen_random_uuid() AS event_id
      ), enqueued AS (
        INSERT INTO automation_outbox (
          event_id, event_type, aggregate_id, session_id, payload,
          payload_fingerprint
        )
        SELECT
          candidate.event_id,
          'commercial_check_terminal',
          updated.commercial_check_id::text,
          updated.session_id,
          jsonb_build_object(
            'schemaVersion', 'turn-trigger.v1',
            'eventId', candidate.event_id::text,
            'sessionId', updated.session_id,
            'triggerType', 'commercial_check_terminal',
            'causationId', updated.commercial_check_id::text,
            'commercialCheckId', updated.commercial_check_id::text,
            'checkType', updated.check_type,
            'status', updated.status,
            'operationMode', COALESCE(updated.operation_mode, 'legacy')
          ),
          encode(digest(concat_ws(':', updated.commercial_check_id::text,
            updated.status, COALESCE(updated.nuevo_stage, ''),
            COALESCE(updated.result::text, '')), 'sha256'), 'hex')
        FROM updated, candidate
        WHERE updated.status IN ('completed', 'error', 'timeout')
          AND updated.previous_status IS DISTINCT FROM updated.status
        ON CONFLICT (event_type, aggregate_id, payload_fingerprint) DO NOTHING
        RETURNING event_id
      )
      SELECT
        commercial_check_id AS "commercialCheckId",
        session_id AS "sessionId",
        check_type AS "checkType",
        subject,
        precheck_job_id AS "precheckJobId",
        status,
        stage_actual AS "stageActual",
        nuevo_stage AS "nuevoStage",
        operation_mode AS "operationMode",
        result,
        created_at AS "createdAt",
        updated_at AS "updatedAt",
        completed_at AS "completedAt",
        (SELECT event_id::text FROM enqueued LIMIT 1) AS "outboxEventId"
      FROM updated
      `,
      commercialCheckId,
      input.precheckJobId ?? null,
      input.status ?? null,
      input.nuevoStage ?? null,
      input.result === undefined ? null : JSON.stringify(input.result),
    );
    return rows[0] ?? null;
  }

  async listLatestCommercialChecks(
    sessionId: string,
  ): Promise<CommercialCheckRow[]> {
    return this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      SELECT DISTINCT ON (check_type)
        commercial_check_id AS "commercialCheckId",
        session_id AS "sessionId",
        check_type AS "checkType",
        subject,
        precheck_job_id AS "precheckJobId",
        status,
        stage_actual AS "stageActual",
        nuevo_stage AS "nuevoStage",
        operation_mode AS "operationMode",
        result,
        created_at AS "createdAt",
        updated_at AS "updatedAt",
        completed_at AS "completedAt"
      FROM commercial_checks
      WHERE session_id = $1
      ORDER BY check_type, updated_at DESC
      `,
      sessionId,
    );
  }

  async getMemorySnapshot(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<ConversationMemorySnapshotRow | null> {
    const rows = await client.$queryRawUnsafe<ConversationMemorySnapshotRow[]>(
      `
      SELECT
        session_id AS "sessionId",
        revision,
        active_goal AS "activeGoal",
        known_data AS "knownData",
        open_questions AS "openQuestions",
        resolved_questions AS "resolvedQuestions",
        do_not_ask AS "doNotAsk",
        active_menu AS "activeMenu",
        pending_operation AS "pendingOperation",
        last_resolution_id AS "lastResolutionId",
        updated_at AS "updatedAt"
      FROM conversation_memory_snapshots
      WHERE session_id = $1
      LIMIT 1
      `,
      sessionId,
    );
    return rows[0] ?? null;
  }

  async compareAndSetMemorySnapshot(input: {
    sessionId: string;
    expectedRevision: number;
    activeGoal: unknown;
    knownData: Record<string, unknown>;
    openQuestions: unknown[];
    resolvedQuestions: unknown[];
    doNotAsk: string[];
    activeMenu: unknown;
    pendingOperation: unknown;
    lastResolutionId: string;
    client?: Prisma.TransactionClient;
  }): Promise<ConversationMemorySnapshotRow | null> {
    const executor = input.client ?? this.prisma;
    const rows = await executor.$queryRawUnsafe<
      ConversationMemorySnapshotRow[]
    >(
      `
      WITH updated AS (
        UPDATE conversation_memory_snapshots
        SET
          revision = revision + 1,
          active_goal = $3::jsonb,
          known_data = $4::jsonb,
          open_questions = $5::jsonb,
          resolved_questions = $6::jsonb,
          do_not_ask = $7::jsonb,
          active_menu = $8::jsonb,
          pending_operation = $9::jsonb,
          last_resolution_id = $10,
          updated_at = now()
        WHERE session_id = $1 AND revision = $2
        RETURNING *
      ), inserted AS (
        INSERT INTO conversation_memory_snapshots (
          session_id, revision, active_goal, known_data, open_questions,
          resolved_questions, do_not_ask, active_menu, pending_operation,
          last_resolution_id
        )
        SELECT $1, 1, $3::jsonb, $4::jsonb, $5::jsonb,
          $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10
        WHERE $2 = 0 AND NOT EXISTS (SELECT 1 FROM updated)
        ON CONFLICT (session_id) DO NOTHING
        RETURNING *
      )
      SELECT
        session_id AS "sessionId", revision, active_goal AS "activeGoal",
        known_data AS "knownData", open_questions AS "openQuestions",
        resolved_questions AS "resolvedQuestions", do_not_ask AS "doNotAsk",
        active_menu AS "activeMenu", pending_operation AS "pendingOperation",
        last_resolution_id AS "lastResolutionId", updated_at AS "updatedAt"
      FROM updated
      UNION ALL
      SELECT
        session_id AS "sessionId", revision, active_goal AS "activeGoal",
        known_data AS "knownData", open_questions AS "openQuestions",
        resolved_questions AS "resolvedQuestions", do_not_ask AS "doNotAsk",
        active_menu AS "activeMenu", pending_operation AS "pendingOperation",
        last_resolution_id AS "lastResolutionId", updated_at AS "updatedAt"
      FROM inserted
      LIMIT 1
      `,
      input.sessionId,
      input.expectedRevision,
      JSON.stringify(input.activeGoal),
      JSON.stringify(input.knownData),
      JSON.stringify(input.openQuestions),
      JSON.stringify(input.resolvedQuestions),
      JSON.stringify(input.doNotAsk),
      JSON.stringify(input.activeMenu),
      JSON.stringify(input.pendingOperation),
      input.lastResolutionId,
    );
    return rows[0] ?? null;
  }

  claimTurnRun(input: {
    turnId: string;
    attemptId: string;
    sessionId: string;
    triggerType: string;
    contextFingerprint: string;
    leaseOwner: string;
    leaseTtlSeconds: number;
    threadVersion: number;
    currentMessageId: string;
    context: Record<string, unknown>;
  }): Promise<{
    acquired: boolean;
    disposition: 'acquired' | 'resumed' | 'busy' | 'terminal' | 'conflict';
    turnId: string;
    runStatus: string | null;
    leaseOwner: string | null;
    leaseExpiresAt: Date | null;
  }> {
    return this.prisma.$transaction(async (tx) => {
      const existingRuns = await tx.$queryRawUnsafe<
        Array<{
          turnId: string;
          contextFingerprint: string | null;
          status: string;
        }>
      >(
        `SELECT turn_id AS "turnId", context_fingerprint AS "contextFingerprint", status
         FROM conversational_turn_runs
         WHERE turn_id = $1 OR request_id = $1
         LIMIT 1
         FOR UPDATE`,
        input.turnId,
      );
      const existingRun = existingRuns[0];
      if (
        existingRun?.contextFingerprint &&
        existingRun.contextFingerprint !== input.contextFingerprint
      ) {
        return {
          acquired: false,
          disposition: 'conflict' as const,
          turnId: input.turnId,
          runStatus: existingRun.status,
          leaseOwner: null,
          leaseExpiresAt: null,
        };
      }
      if (
        existingRun &&
        ['completed', 'invalid', 'error'].includes(existingRun.status)
      ) {
        return {
          acquired: false,
          disposition: 'terminal' as const,
          turnId: input.turnId,
          runStatus: existingRun.status,
          leaseOwner: null,
          leaseExpiresAt: null,
        };
      }

      const leases = await tx.$queryRawUnsafe<
        Array<{
          turnId: string;
          leaseOwner: string;
          leaseExpiresAt: Date;
        }>
      >(
        `
        INSERT INTO conversation_session_leases (
          session_id, turn_id, lease_owner, lease_expires_at
        ) VALUES (
          $1, $2, $3, now() + ($4 * interval '1 second')
        )
        ON CONFLICT (session_id) DO UPDATE SET
          turn_id = EXCLUDED.turn_id,
          lease_owner = EXCLUDED.lease_owner,
          lease_expires_at = EXCLUDED.lease_expires_at,
          updated_at = now()
        WHERE
          conversation_session_leases.lease_expires_at <= now()
          OR conversation_session_leases.turn_id = EXCLUDED.turn_id
        RETURNING
          turn_id AS "turnId",
          lease_owner AS "leaseOwner",
          lease_expires_at AS "leaseExpiresAt"
        `,
        input.sessionId,
        input.turnId,
        input.leaseOwner,
        input.leaseTtlSeconds,
      );
      const lease = leases[0];
      if (!lease) {
        const busyLease = await tx.$queryRawUnsafe<
          Array<{
            turnId: string;
            leaseOwner: string;
            leaseExpiresAt: Date;
          }>
        >(
          `SELECT turn_id AS "turnId", lease_owner AS "leaseOwner",
             lease_expires_at AS "leaseExpiresAt"
           FROM conversation_session_leases WHERE session_id = $1`,
          input.sessionId,
        );
        return {
          acquired: false,
          disposition: 'busy' as const,
          turnId: busyLease[0]?.turnId ?? input.turnId,
          runStatus: null,
          leaseOwner: busyLease[0]?.leaseOwner ?? null,
          leaseExpiresAt: busyLease[0]?.leaseExpiresAt ?? null,
        };
      }

      const runStatus = existingRun ? 'resumed' : 'claimed';
      await tx.$executeRawUnsafe(
        `
        INSERT INTO conversational_turn_runs (
          request_id, turn_id, attempt_id, session_id, thread_version,
          message_id, rag_turn_request, trigger_type, context_fingerprint,
          lease_owner, lease_expires_at, status
        ) VALUES (
          $1, $1, $2::uuid, $3, $4, $5, $6::jsonb, $7, $8, $9,
          $10, 'claimed'
        )
        ON CONFLICT (request_id) DO UPDATE SET
          attempt_id = EXCLUDED.attempt_id,
          lease_owner = EXCLUDED.lease_owner,
          lease_expires_at = EXCLUDED.lease_expires_at,
          status = CASE
            WHEN conversational_turn_runs.status = 'waiting_external'
              THEN conversational_turn_runs.status
            ELSE 'claimed'
          END,
          updated_at = now()
        `,
        input.turnId,
        input.attemptId,
        input.sessionId,
        input.threadVersion,
        input.currentMessageId,
        JSON.stringify(input.context),
        input.triggerType,
        input.contextFingerprint,
        input.leaseOwner,
        lease.leaseExpiresAt,
      );
      return {
        acquired: true,
        disposition: existingRun ? ('resumed' as const) : ('acquired' as const),
        turnId: input.turnId,
        runStatus,
        leaseOwner: lease.leaseOwner,
        leaseExpiresAt: lease.leaseExpiresAt,
      };
    });
  }

  async transitionThreadStage(
    input: {
      sessionId: string;
      turnId: string;
      effectId: string;
      expectedStage: string;
      targetStage: string;
      route?: string | null;
    },
    tx: Prisma.TransactionClient,
  ): Promise<{
    disposition:
      | 'applied'
      | 'idempotent'
      | 'thread_not_found'
      | 'turn_not_claimed'
      | 'stale_stage'
      | 'invalid_path';
    actualStage: string | null;
    threadId: string | null;
    actorExternalId: string | null;
    objectType: string | null;
    sourceChannel: string | null;
  }> {
    const threads = await tx.$queryRawUnsafe<
      Array<{
        threadId: string;
        actorExternalId: string;
        objectType: string;
        sourceChannel: string | null;
        threadStage: string;
      }>
    >(
      `SELECT id AS "threadId", actor_external_id AS "actorExternalId",
         object_type AS "objectType", source_channel AS "sourceChannel",
         thread_stage AS "threadStage"
       FROM threads WHERE session_id = $1 LIMIT 1 FOR UPDATE`,
      input.sessionId,
    );
    const thread = threads[0];
    if (!thread) {
      return {
        disposition: 'thread_not_found',
        actualStage: null,
        threadId: null,
        actorExternalId: null,
        objectType: null,
        sourceChannel: null,
      };
    }

    const dedupeKey = `stage-transition:${input.effectId}`;
    const priorEvents = await tx.$queryRawUnsafe<Array<{ exists: boolean }>>(
      `SELECT true AS "exists" FROM thread_events WHERE dedupe_key = $1 LIMIT 1`,
      dedupeKey,
    );
    if (priorEvents[0]?.exists) {
      return {
        disposition: 'idempotent',
        actualStage: thread.threadStage,
        threadId: thread.threadId,
        actorExternalId: thread.actorExternalId,
        objectType: thread.objectType,
        sourceChannel: thread.sourceChannel,
      };
    }

    const claimedRuns = await tx.$queryRawUnsafe<Array<{ claimed: boolean }>>(
      `SELECT true AS "claimed"
       FROM conversational_turn_runs r
       JOIN conversation_session_leases l
         ON l.session_id = r.session_id AND l.turn_id = r.turn_id
       WHERE r.turn_id = $1 AND r.session_id = $2
         AND r.status IN ('claimed', 'waiting_external')
         AND l.lease_expires_at > now()
       LIMIT 1`,
      input.turnId,
      input.sessionId,
    );
    if (!claimedRuns[0]?.claimed) {
      return {
        disposition: 'turn_not_claimed',
        actualStage: thread.threadStage,
        threadId: thread.threadId,
        actorExternalId: thread.actorExternalId,
        objectType: thread.objectType,
        sourceChannel: thread.sourceChannel,
      };
    }
    if (thread.threadStage !== input.expectedStage) {
      return {
        disposition: 'stale_stage',
        actualStage: thread.threadStage,
        threadId: thread.threadId,
        actorExternalId: thread.actorExternalId,
        objectType: thread.objectType,
        sourceChannel: thread.sourceChannel,
      };
    }

    const allowed = await tx.$queryRawUnsafe<Array<{ allowed: boolean }>>(
      `SELECT true AS "allowed" FROM stage_templates
       WHERE activo = true AND stage_actual = $1 AND nuevo_stage = $2
         AND ($3::text IS NULL OR stage_route = $3)
       LIMIT 1`,
      input.expectedStage,
      input.targetStage,
      input.route ?? null,
    );
    if (!allowed[0]?.allowed) {
      return {
        disposition: 'invalid_path',
        actualStage: thread.threadStage,
        threadId: thread.threadId,
        actorExternalId: thread.actorExternalId,
        objectType: thread.objectType,
        sourceChannel: thread.sourceChannel,
      };
    }

    await tx.$executeRawUnsafe(
      `UPDATE threads SET thread_stage = $2, updated_at = now()
       WHERE session_id = $1 AND thread_stage = $3`,
      input.sessionId,
      input.targetStage,
      input.expectedStage,
    );
    return {
      disposition: 'applied',
      actualStage: input.targetStage,
      threadId: thread.threadId,
      actorExternalId: thread.actorExternalId,
      objectType: thread.objectType,
      sourceChannel: thread.sourceChannel,
    };
  }

  async prepareTurnResolution(
    input: {
      turnId: string;
      sessionId: string;
      resolutionId: string;
      resolutionFingerprint: string;
      contextFingerprint: string;
      resolverVersion: string;
      interpretation: Record<string, unknown>;
      decision: Record<string, unknown>;
      memoryPatchProposal?: unknown;
      validation?: Record<string, unknown> | null;
    },
    tx: Prisma.TransactionClient,
  ): Promise<{
    disposition:
      | 'applied'
      | 'idempotent'
      | 'not_found'
      | 'context_conflict'
      | 'resolution_conflict'
      | 'lease_expired'
      | 'invalid_status';
  }> {
    const runs = await tx.$queryRawUnsafe<
      Array<{
        status: string;
        contextFingerprint: string | null;
        resolutionId: string | null;
        resolutionFingerprint: string | null;
        activeLease: boolean;
      }>
    >(
      `SELECT r.status, r.context_fingerprint AS "contextFingerprint",
         r.resolution_id AS "resolutionId",
         r.resolution_fingerprint AS "resolutionFingerprint",
         EXISTS (
           SELECT 1 FROM conversation_session_leases lease
           WHERE lease.session_id = r.session_id
             AND lease.turn_id = r.turn_id
             AND lease.lease_expires_at > now()
         ) AS "activeLease"
       FROM conversational_turn_runs r
       WHERE r.turn_id = $1 AND r.session_id = $2
       LIMIT 1 FOR UPDATE OF r`,
      input.turnId,
      input.sessionId,
    );
    const run = runs[0];
    if (!run) return { disposition: 'not_found' };
    if (run.contextFingerprint !== input.contextFingerprint) {
      return { disposition: 'context_conflict' };
    }
    if (run.resolutionId) {
      return {
        disposition:
          run.resolutionId === input.resolutionId &&
          run.resolutionFingerprint === input.resolutionFingerprint
            ? 'idempotent'
            : 'resolution_conflict',
      };
    }
    if (!run.activeLease) return { disposition: 'lease_expired' };
    if (!['claimed', 'waiting_external'].includes(run.status)) {
      return { disposition: 'invalid_status' };
    }

    await tx.$executeRawUnsafe(
      `UPDATE conversational_turn_runs
       SET resolution_id = $3, resolution_fingerprint = $4,
         turn_interpretation = $5::jsonb,
         context_delta = $6::jsonb,
         policy_decision = $7::jsonb,
         orchestration_envelope = NULL,
         execution_plan = NULL,
         validation = $8::jsonb,
         resolver_version = $9,
         status = 'resolved', updated_at = now()
       WHERE turn_id = $1 AND session_id = $2`,
      input.turnId,
      input.sessionId,
      input.resolutionId,
      input.resolutionFingerprint,
      JSON.stringify(input.interpretation),
      input.memoryPatchProposal
        ? JSON.stringify(input.memoryPatchProposal)
        : null,
      JSON.stringify(input.decision),
      input.validation ? JSON.stringify(input.validation) : null,
      input.resolverVersion,
    );
    return { disposition: 'applied' };
  }

  async persistEffectResult(
    input: {
      turnId: string;
      effectId: string;
      sessionId: string;
      effectType: string;
      status: string;
      resultRef?: string | null;
      errorCode?: string | null;
      runStatus?: string;
      releaseLease?: boolean;
    },
    tx: Prisma.TransactionClient,
  ): Promise<{
    disposition:
      | 'applied'
      | 'idempotent'
      | 'not_found'
      | 'conflict'
      | 'lease_expired'
      | 'invalid_status';
  }> {
    const runs = await tx.$queryRawUnsafe<
      Array<{ status: string; activeLease: boolean }>
    >(
      `SELECT r.status, EXISTS (
         SELECT 1 FROM conversation_session_leases lease
         WHERE lease.session_id = r.session_id
           AND lease.turn_id = r.turn_id
           AND lease.lease_expires_at > now()
       ) AS "activeLease"
       FROM conversational_turn_runs r
       WHERE r.turn_id = $1 AND r.session_id = $2
       LIMIT 1 FOR UPDATE OF r`,
      input.turnId,
      input.sessionId,
    );
    const run = runs[0];
    if (!run) return { disposition: 'not_found' };

    const priorRows = await tx.$queryRawUnsafe<
      Array<{
        requestId: string;
        sessionId: string;
        commandId: string;
        commandType: string;
        status: string;
        result: unknown;
        errorCode: string | null;
      }>
    >(
      `SELECT request_id AS "requestId", session_id AS "sessionId",
         command_id AS "commandId", command_type AS "commandType",
         status, result, error_code AS "errorCode"
       FROM conversational_command_results
       WHERE command_result_id = $1 LIMIT 1`,
      input.effectId,
    );
    const prior = priorRows[0];
    if (prior) {
      const priorResult =
        prior.result && typeof prior.result === 'object'
          ? (prior.result as Record<string, unknown>)
          : null;
      const same =
        prior.requestId === input.turnId &&
        prior.sessionId === input.sessionId &&
        prior.commandId === input.effectId &&
        prior.commandType === input.effectType &&
        prior.status === input.status &&
        (priorResult?.['resultRef'] ?? null) === (input.resultRef ?? null) &&
        prior.errorCode === (input.errorCode ?? null);
      return { disposition: same ? 'idempotent' : 'conflict' };
    }
    if (!run.activeLease) return { disposition: 'lease_expired' };
    if (!['resolved', 'waiting_external'].includes(run.status)) {
      return { disposition: 'invalid_status' };
    }

    await tx.$executeRawUnsafe(
      `INSERT INTO conversational_command_results (
         command_result_id, request_id, session_id, command_id,
         command_type, status, result, error_code
       ) VALUES ($1, $2, $3, $1, $4, $5, $6::jsonb, $7)`,
      input.effectId,
      input.turnId,
      input.sessionId,
      input.effectType,
      input.status,
      input.resultRef ? JSON.stringify({ resultRef: input.resultRef }) : null,
      input.errorCode ?? null,
    );
    if (input.runStatus) {
      await tx.$executeRawUnsafe(
        `UPDATE conversational_turn_runs
         SET status = $2,
           lease_owner = CASE WHEN $3 THEN NULL ELSE lease_owner END,
           lease_expires_at = CASE WHEN $3 THEN NULL ELSE lease_expires_at END,
           updated_at = now()
         WHERE turn_id = $1 AND session_id = $4`,
        input.turnId,
        input.runStatus,
        input.releaseLease === true,
        input.sessionId,
      );
    }
    if (input.releaseLease) {
      await tx.$executeRawUnsafe(
        `DELETE FROM conversation_session_leases
         WHERE session_id = $1 AND turn_id = $2`,
        input.sessionId,
        input.turnId,
      );
    }
    return { disposition: 'applied' };
  }

  async upsertTurnRun(input: {
    requestId: string;
    sessionId: string;
    threadVersion: number;
    messageId: string;
    ragTurnRequest: Record<string, unknown>;
    turnInterpretation?: Record<string, unknown> | null;
    contextDelta?: Record<string, unknown> | null;
    policyDecision?: Record<string, unknown> | null;
    orchestrationEnvelope?: Record<string, unknown> | null;
    executionPlan?: Record<string, unknown> | null;
    validation?: Record<string, unknown> | null;
    status: string;
    errorCode?: string | null;
    errorMessage?: string | null;
  }) {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      `
      INSERT INTO conversational_turn_runs (
        request_id, session_id, thread_version, message_id, rag_turn_request,
        turn_interpretation, context_delta, policy_decision, orchestration_envelope,
        execution_plan, validation, status, error_code, error_message
      ) VALUES (
        $1, $2, $3, $4, $5::jsonb,
        $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb,
        $10::jsonb, $11::jsonb, $12, $13, $14
      )
      ON CONFLICT (request_id) DO UPDATE SET
        turn_interpretation = EXCLUDED.turn_interpretation,
        context_delta = EXCLUDED.context_delta,
        policy_decision = EXCLUDED.policy_decision,
        orchestration_envelope = EXCLUDED.orchestration_envelope,
        execution_plan = EXCLUDED.execution_plan,
        validation = EXCLUDED.validation,
        status = EXCLUDED.status,
        error_code = EXCLUDED.error_code,
        error_message = EXCLUDED.error_message,
        updated_at = now()
      RETURNING id
      `,
      input.requestId,
      input.sessionId,
      input.threadVersion,
      input.messageId,
      JSON.stringify(input.ragTurnRequest),
      input.turnInterpretation
        ? JSON.stringify(input.turnInterpretation)
        : null,
      input.contextDelta ? JSON.stringify(input.contextDelta) : null,
      input.policyDecision ? JSON.stringify(input.policyDecision) : null,
      input.orchestrationEnvelope
        ? JSON.stringify(input.orchestrationEnvelope)
        : null,
      input.executionPlan ? JSON.stringify(input.executionPlan) : null,
      input.validation ? JSON.stringify(input.validation) : null,
      input.status,
      input.errorCode ?? null,
      input.errorMessage ?? null,
    );
    return rows[0];
  }

  async insertCommandResult(
    input: {
      commandResultId: string;
      requestId: string;
      sessionId: string;
      commandId: string;
      commandType: string;
      status: string;
      result?: Record<string, unknown> | null;
      errorCode?: string | null;
      errorMessage?: string | null;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ) {
    await client.$executeRawUnsafe(
      `
      INSERT INTO conversational_command_results (
        command_result_id, request_id, session_id, command_id, command_type,
        status, result, error_code, error_message
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9
      )
      ON CONFLICT (command_result_id) DO UPDATE SET
        status = EXCLUDED.status,
        result = EXCLUDED.result,
        error_code = EXCLUDED.error_code,
        error_message = EXCLUDED.error_message
      `,
      input.commandResultId,
      input.requestId,
      input.sessionId,
      input.commandId,
      input.commandType,
      input.status,
      input.result ? JSON.stringify(input.result) : null,
      input.errorCode ?? null,
      input.errorMessage ?? null,
    );
  }
}
