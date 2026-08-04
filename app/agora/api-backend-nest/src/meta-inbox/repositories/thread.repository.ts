import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import type {
  ThreadRow,
  ThreadIdentity,
  ThreadControlSnapshot,
  StageTemplateRow,
} from './../services/thread-domain.types';

/**
 * Unico punto de acceso SQL/ORM a la tabla `threads` (+ meta_inbox_contacts
 * para el flujo de creacion WhatsApp, + stage_templates para caminos de stage).
 * Sin cache, sin hidratacion de queue timing, sin logica de negocio: eso vive
 * en ThreadQueryService/ThreadControlUseCase, que son los que llaman aca.
 */
@Injectable()
export class ThreadRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  // ── Lecturas ─────────────────────────────────────────────────────────────

  findThreadsList(params: {
    statusClause: string;
    objectTypeClause: string;
    attentionModeClause: string;
    scopeClause: string;
    limit: number;
    offset: number;
  }): Promise<ThreadRow[]> {
    // raw: LATERAL JOIN para latest actor_lifecycle + JSONB operator para filtro openedFromAgenda
    return this.prisma.$queryRawUnsafe<ThreadRow[]>(`
      SELECT
        t.id AS "threadId",
        t.session_id AS "sessionId",
        t.actor_external_id AS "actorExternalId",
        t.object_type AS "objectType",
        t.source_channel AS "sourceChannel",
        t.thread_status AS "threadStatus",
        t.attention_mode AS "attentionMode",
        t.thread_stage AS "threadStage",
        t.assigned_user_id AS "assignedUserId",
        au.username AS "assignedUsername",
        NULLIF(TRIM(CONCAT(COALESCE(au.nombre, ''), ' ', COALESCE(au.apellido, ''))), '') AS "assignedDisplayName",
        t.assigned_at AS "assignedAt",
        t.assignment_source AS "assignmentSource",
        t.last_assigned_user_id AS "lastAssignedUserId",
        t.queue_entered_at AS "queueEnteredAt",
        t.metadata AS "metadata",
        COALESCE(c.display_name, 'Nuevo') AS "displayName",
        c.first_name AS "firstName",
        c.last_name AS "lastName",
        c.phone AS "phone",
        c.rut AS "rut",
        c.address AS "address",
        c.email AS "email",
        c.notes AS "notes",
        c.city AS "city",
        c.region AS "region",
        c.comuna AS "comuna",
        c.metadata->'wa'->>'blockStatus' AS "whatsappBlockStatus",
        c.metadata->'wa'->>'blockUpdatedAt' AS "whatsappBlockUpdatedAt",
        c.metadata->'wa'->>'blockJidUsed' AS "whatsappBlockJidUsed",
        sc.score::text AS "actorScore",
        lc.state::text AS "actorLifecycleState",
        lc.occurred_at AS "actorLifecycleUpdatedAt",
        t.last_message_text AS "lastMessageText",
        COALESCE(t.last_direction, 'INCOMING') AS "lastDirection",
        t.last_message_at AS "lastMessageAt"
      FROM threads t
      LEFT JOIN meta_inbox_contacts c
        ON c.actor_external_id = t.actor_external_id
       AND c.object_type = t.object_type
      LEFT JOIN actor_score sc
        ON sc.actor_external_id = t.actor_external_id
      LEFT JOIN usuarios au
        ON au.id = t.assigned_user_id
      LEFT JOIN LATERAL (
        SELECT al.state, al.occurred_at
        FROM actor_lifecycle al
        WHERE al.actor_external_id = t.actor_external_id
        ORDER BY al.occurred_at DESC
        LIMIT 1
      ) lc ON true
      WHERE ${params.statusClause}
        ${params.objectTypeClause}
        ${params.attentionModeClause}
        ${params.scopeClause}
        AND (
          t.last_direction IN ('INCOMING', 'OUTGOING')
          OR EXISTS (
            SELECT 1
            FROM thread_messages s
            WHERE s.session_id = t.session_id
              AND s.direction IN ('INCOMING', 'OUTGOING')
          )
          OR (t.last_message_at IS NOT NULL AND t.thread_status IN ('OPEN', 'ARCHIVED', 'CLOSED'))
          OR (t.object_type = 'WHATSAPP' AND t.metadata->>'openedFromAgenda' = 'true')
        )
      ORDER BY t.last_message_at DESC NULLS LAST
      LIMIT ${params.limit}
      OFFSET ${params.offset}
    `);
  }

  findThreadRowBySessionId(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<ThreadRow[]> {
    // raw: multi-table JOIN con LATERAL para actor_lifecycle + actor_score en un query
    return client.$queryRawUnsafe<ThreadRow[]>(
      `SELECT
        t.id AS "threadId",
        t.session_id AS "sessionId",
        t.actor_external_id AS "actorExternalId",
        t.object_type AS "objectType",
        t.source_channel AS "sourceChannel",
        t.thread_status AS "threadStatus",
        t.attention_mode AS "attentionMode",
        t.thread_stage AS "threadStage",
        t.assigned_user_id AS "assignedUserId",
        au.username AS "assignedUsername",
        NULLIF(TRIM(CONCAT(COALESCE(au.nombre, ''), ' ', COALESCE(au.apellido, ''))), '') AS "assignedDisplayName",
        t.assigned_at AS "assignedAt",
        t.assignment_source AS "assignmentSource",
        t.last_assigned_user_id AS "lastAssignedUserId",
        t.queue_entered_at AS "queueEnteredAt",
        t.metadata AS "metadata",
        COALESCE(c.display_name, 'Nuevo') AS "displayName",
        c.first_name AS "firstName",
        c.last_name AS "lastName",
        c.phone AS "phone",
        c.rut AS "rut",
        c.address AS "address",
        c.email AS "email",
        c.notes AS "notes",
        c.city AS "city",
        c.region AS "region",
        c.comuna AS "comuna",
        sc.score::text AS "actorScore",
        lc.state::text AS "actorLifecycleState",
        lc.occurred_at AS "actorLifecycleUpdatedAt",
        t.last_message_text AS "lastMessageText",
        COALESCE(t.last_direction, 'INCOMING') AS "lastDirection",
        t.last_message_at AS "lastMessageAt"
       FROM threads t
       LEFT JOIN meta_inbox_contacts c
         ON c.actor_external_id = t.actor_external_id
       AND c.object_type = t.object_type
       LEFT JOIN usuarios au ON au.id = t.assigned_user_id
       LEFT JOIN actor_score sc ON sc.actor_external_id = t.actor_external_id
       LEFT JOIN LATERAL (
         SELECT al.state, al.occurred_at
         FROM actor_lifecycle al
         WHERE al.actor_external_id = t.actor_external_id
         ORDER BY al.occurred_at DESC
         LIMIT 1
       ) lc ON true
       WHERE t.session_id = $1
       LIMIT 1`,
      sessionId,
    );
  }

  findThreadIdentityBySessionId(sessionId: string): Promise<ThreadIdentity[]> {
    return this.prisma.$queryRawUnsafe<ThreadIdentity[]>(
      `SELECT
        session_id AS "sessionId",
        actor_external_id AS "actorExternalId",
        object_type AS "objectType",
        source_channel AS "sourceChannel",
        fca_session_id AS "fcaSessionId"
       FROM threads
       WHERE session_id = $1
       LIMIT 1`,
      sessionId,
    );
  }

  findThreadIdentityFromMessagesBySessionId(
    sessionId: string,
  ): Promise<ThreadIdentity[]> {
    return this.prisma.$queryRawUnsafe<ThreadIdentity[]>(
      `SELECT
        session_id AS "sessionId",
        actor_external_id AS "actorExternalId",
        object_type AS "objectType",
        source_channel AS "sourceChannel"
       FROM thread_messages
       WHERE session_id = $1
       ORDER BY occurred_at DESC
       LIMIT 1`,
      sessionId,
    );
  }

  findThreadSnapshotBySessionId(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<ThreadControlSnapshot[]> {
    return client.$queryRawUnsafe<ThreadControlSnapshot[]>(
      `SELECT
        threads.id AS "threadId",
        session_id AS "sessionId",
        actor_external_id AS "actorExternalId",
        object_type AS "objectType",
        source_channel AS "sourceChannel",
        thread_status AS "threadStatus",
        attention_mode AS "attentionMode",
        thread_stage AS "threadStage",
        metadata->'stage_control'->>'threadFlow' AS "threadFlow",
        assigned_user_id AS "assignedUserId",
        au.username AS "assignedUsername",
        NULLIF(TRIM(CONCAT(COALESCE(au.nombre, ''), ' ', COALESCE(au.apellido, ''))), '') AS "assignedDisplayName",
        assigned_at AS "assignedAt",
        assignment_source AS "assignmentSource",
        last_assigned_user_id AS "lastAssignedUserId",
        queue_entered_at AS "queueEnteredAt",
        metadata->'stage_control' AS "stageControl",
        last_message_text AS "lastMessageText",
        last_direction AS "lastDirection",
        last_message_at AS "lastMessageAt"
       FROM threads
       LEFT JOIN usuarios au ON au.id = threads.assigned_user_id
       WHERE session_id = $1
       LIMIT 1`,
      sessionId,
    );
  }

  findPreferredThreadByActor(
    actorExternalId: string,
    objectType: string,
    includeClosed: boolean,
  ): Promise<ThreadRow[]> {
    return this.prisma.$queryRawUnsafe<ThreadRow[]>(
      `SELECT
        t.id AS "threadId",
        t.session_id AS "sessionId",
        t.actor_external_id AS "actorExternalId",
        t.object_type AS "objectType",
        t.source_channel AS "sourceChannel",
        t.thread_status AS "threadStatus",
        t.attention_mode AS "attentionMode",
        t.thread_stage AS "threadStage",
        t.assigned_user_id AS "assignedUserId",
        au.username AS "assignedUsername",
        NULLIF(TRIM(CONCAT(COALESCE(au.nombre, ''), ' ', COALESCE(au.apellido, ''))), '') AS "assignedDisplayName",
        t.assigned_at AS "assignedAt",
        t.assignment_source AS "assignmentSource",
        t.last_assigned_user_id AS "lastAssignedUserId",
        t.queue_entered_at AS "queueEnteredAt",
        t.metadata AS "metadata",
        COALESCE(c.display_name, 'Nuevo') AS "displayName",
        c.phone AS "phone",
        c.email AS "email",
        c.notes AS "notes",
        c.city AS "city",
        c.metadata->'wa'->>'blockStatus' AS "whatsappBlockStatus",
        c.metadata->'wa'->>'blockUpdatedAt' AS "whatsappBlockUpdatedAt",
        c.metadata->'wa'->>'blockJidUsed' AS "whatsappBlockJidUsed",
        sc.score::text AS "actorScore",
        lc.state::text AS "actorLifecycleState",
        lc.occurred_at AS "actorLifecycleUpdatedAt",
        t.last_message_text AS "lastMessageText",
        COALESCE(t.last_direction, 'INCOMING') AS "lastDirection",
        t.last_message_at AS "lastMessageAt"
       FROM threads t
       LEFT JOIN meta_inbox_contacts c
         ON c.actor_external_id = t.actor_external_id
       AND c.object_type = t.object_type
       LEFT JOIN usuarios au ON au.id = t.assigned_user_id
       LEFT JOIN actor_score sc ON sc.actor_external_id = t.actor_external_id
       LEFT JOIN LATERAL (
         SELECT al.state, al.occurred_at
         FROM actor_lifecycle al
         WHERE al.actor_external_id = t.actor_external_id
         ORDER BY al.occurred_at DESC
         LIMIT 1
       ) lc ON true
       WHERE t.actor_external_id = $1
         AND t.object_type = $2
         AND ($3::boolean = true OR t.thread_status <> 'CLOSED')
       ORDER BY
         CASE t.thread_status
           WHEN 'OPEN' THEN 0
           WHEN 'ARCHIVED' THEN 1
           WHEN 'CLOSED' THEN 2
           ELSE 3
         END ASC,
         t.updated_at DESC NULLS LAST,
         t.last_message_at DESC NULLS LAST
       LIMIT 1`,
      actorExternalId,
      objectType,
      includeClosed,
    );
  }

  findOpenThreadLoadByUser(): Promise<
    Array<{
      userId: number;
      username: string | null;
      displayName: string | null;
      openThreads: number;
    }>
  > {
    return this.prisma.$queryRawUnsafe<
      Array<{
        userId: number;
        username: string | null;
        displayName: string | null;
        openThreads: number;
      }>
    >(
      `SELECT
        t.assigned_user_id AS "userId",
        u.username AS "username",
        NULLIF(TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellido, ''))), '') AS "displayName",
        COUNT(*)::int AS "openThreads"
       FROM threads t
       LEFT JOIN usuarios u ON u.id = t.assigned_user_id
       WHERE t.attention_mode = 'HUMAN'
         AND t.assigned_user_id IS NOT NULL
         AND t.thread_status = 'OPEN'
       GROUP BY t.assigned_user_id, u.username, u.nombre, u.apellido`,
    );
  }

  findStageTemplatePaths(stageActual: string): Promise<StageTemplateRow[]> {
    return this.prisma.$queryRawUnsafe<StageTemplateRow[]>(
      `SELECT
        stage_actual AS "stageActual",
        posicion,
        posibles_match AS "posiblesMatch",
        es_fallback AS "esFallback",
        procesa_datos AS "procesaDatos",
        dato_esperado AS "datoEsperado",
        modo_default AS "modoDefault",
        factible,
        decision,
        accion,
        nuevo_stage AS "nuevoStage",
        tipo_respuesta AS "tipoRespuesta",
        stage_route AS "stageRoute"
       FROM stage_templates
       WHERE stage_actual = $1 AND activo = true
       ORDER BY posicion ASC NULLS LAST`,
      stageActual,
    );
  }

  // ── Escrituras: mensajeria ──────────────────────────────────────────────

  async upsertThreadRecord(
    input: {
      sessionId: string;
      actorExternalId: string;
      objectType: string;
      sourceChannel: string | null;
      lastMessageText: string | null;
      lastDirection: 'INCOMING' | 'OUTGOING' | 'SYSTEM';
      lastMessageAt: Date;
      routingMetadata?: Record<string, unknown> | null;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `INSERT INTO threads (
        session_id, actor_external_id, object_type, source_channel,
        last_message_text, last_direction, last_message_at,
        last_incoming_at, last_outgoing_at, metadata, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6::varchar(16), $7::timestamptz,
        CASE WHEN $6::varchar(16) = 'INCOMING' THEN $7::timestamptz ELSE NULL::timestamptz END,
        CASE WHEN $6::varchar(16) = 'OUTGOING' THEN $7::timestamptz ELSE NULL::timestamptz END,
        COALESCE($8::jsonb, '{}'::jsonb),
        now()
      )
      ON CONFLICT (session_id)
      DO UPDATE SET
        actor_external_id = EXCLUDED.actor_external_id,
        object_type = EXCLUDED.object_type,
        source_channel = COALESCE(EXCLUDED.source_channel, threads.source_channel),
        last_message_text = CASE
          WHEN EXCLUDED.last_direction IN ('INCOMING', 'OUTGOING') THEN EXCLUDED.last_message_text
          ELSE threads.last_message_text
        END,
        last_direction = CASE
          WHEN EXCLUDED.last_direction IN ('INCOMING', 'OUTGOING') THEN EXCLUDED.last_direction
          ELSE threads.last_direction
        END,
        last_message_at = CASE
          WHEN EXCLUDED.last_direction IN ('INCOMING', 'OUTGOING') THEN EXCLUDED.last_message_at
          ELSE threads.last_message_at
        END,
        last_incoming_at = CASE
          WHEN EXCLUDED.last_direction = 'INCOMING' THEN EXCLUDED.last_message_at
          ELSE threads.last_incoming_at
        END,
        last_outgoing_at = CASE
          WHEN EXCLUDED.last_direction = 'OUTGOING' THEN EXCLUDED.last_message_at
          ELSE threads.last_outgoing_at
        END,
        metadata = CASE
          WHEN $8::jsonb IS NULL THEN threads.metadata
          ELSE COALESCE(threads.metadata, '{}'::jsonb) || $8::jsonb
        END,
        updated_at = now()`,
      input.sessionId,
      input.actorExternalId,
      input.objectType,
      input.sourceChannel,
      input.lastMessageText,
      input.lastDirection,
      input.lastMessageAt,
      input.routingMetadata ? JSON.stringify(input.routingMetadata) : null,
    );
  }

  // ── Escrituras: creacion manual de thread WhatsApp (Agenda) ─────────────

  findWhatsappContact(
    actorExternalId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<{ actor_external_id: string } | null> {
    return client.meta_inbox_contacts.findUnique({
      where: {
        actor_external_id_object_type: {
          actor_external_id: actorExternalId,
          object_type: 'WHATSAPP',
        },
      },
      select: { actor_external_id: true },
    });
  }

  async lockWhatsappContact(
    actorExternalId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$queryRawUnsafe(
      `SELECT actor_external_id
       FROM meta_inbox_contacts
       WHERE actor_external_id = $1
         AND object_type = 'WHATSAPP'
       FOR UPDATE`,
      actorExternalId,
    );
  }

  findOpenOrArchivedThreadByActor(
    actorExternalId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<{ session_id: string } | null> {
    return client.threads.findFirst({
      where: {
        actor_external_id: actorExternalId,
        object_type: 'WHATSAPP',
        thread_status: { in: ['OPEN', 'ARCHIVED'] },
      },
      orderBy: [
        { updated_at: 'desc' },
        { last_message_at: { sort: 'desc', nulls: 'last' } },
      ],
      select: { session_id: true },
    });
  }

  findLatestThreadByActor(
    actorExternalId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<{ session_id: string } | null> {
    return client.threads.findFirst({
      where: { actor_external_id: actorExternalId, object_type: 'WHATSAPP' },
      orderBy: [
        { updated_at: 'desc' },
        { last_message_at: { sort: 'desc', nulls: 'last' } },
      ],
      select: { session_id: true },
    });
  }

  countThreadsByActor(
    actorExternalId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.threads.count({
      where: { actor_external_id: actorExternalId, object_type: 'WHATSAPP' },
    });
  }

  async upsertWhatsappThread(
    sessionId: string,
    actorExternalId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.threads.upsert({
      where: { session_id: sessionId },
      create: {
        session_id: sessionId,
        actor_external_id: actorExternalId,
        object_type: 'WHATSAPP',
        source_channel: 'baileys_whatsapp',
        thread_status: 'OPEN',
        attention_mode: 'HUMAN',
        thread_stage: 'inicio',
        metadata: { openedFromAgenda: true, openedManually: true },
        updated_at: new Date(),
      },
      update: {},
    });
  }

  async resumeArchivedThread(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    // raw: JSONB || merge para agregar 'resumedFromAgenda' + CASE condicional en archived_at
    await client.$executeRawUnsafe(
      `UPDATE threads
       SET
         thread_status = CASE WHEN thread_status = 'ARCHIVED' THEN 'OPEN' ELSE thread_status END,
         archived_at = CASE WHEN thread_status = 'ARCHIVED' THEN NULL ELSE archived_at END,
         attention_mode = CASE WHEN thread_status = 'ARCHIVED' THEN 'HUMAN' ELSE attention_mode END,
         assigned_user_id = CASE WHEN thread_status = 'ARCHIVED' THEN NULL ELSE assigned_user_id END,
         assigned_at = CASE WHEN thread_status = 'ARCHIVED' THEN NULL ELSE assigned_at END,
         assignment_source = CASE WHEN thread_status = 'ARCHIVED' THEN NULL ELSE assignment_source END,
         queue_entered_at = CASE WHEN thread_status = 'ARCHIVED' THEN now() ELSE queue_entered_at END,
         metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('resumedFromAgenda', true),
         updated_at = now()
       WHERE session_id = $1`,
      sessionId,
    );
  }

  async ensureQueueEnteredAt(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE threads
       SET queue_entered_at = COALESCE(queue_entered_at, now())
       WHERE session_id = $1
         AND attention_mode = 'HUMAN'`,
      sessionId,
    );
  }

  // ── Escrituras: control de atencion ─────────────────────────────────────

  async updateThreadControlFields(
    sessionId: string,
    input: {
      threadStatus: string | null;
      attentionMode: string | null;
      threadStage: string | null;
      stageControlJson: string | null;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    // raw: jsonb_set para merge parcial de stage_control + CASE para archived_at/closed_at condicionales
    await client.$executeRawUnsafe(
      `UPDATE threads
       SET
         thread_status = COALESCE($2, thread_status),
         attention_mode = COALESCE($3, attention_mode),
         thread_stage = COALESCE($4, thread_stage),
         metadata = CASE
           WHEN $5::jsonb IS NULL THEN metadata
           ELSE jsonb_set(
             COALESCE(metadata, '{}'::jsonb),
             '{stage_control}',
             COALESCE(metadata->'stage_control', '{}'::jsonb) || $5::jsonb,
             true
           )
         END,
         assigned_user_id = CASE
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) <> 'HUMAN' THEN NULL
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) = 'HUMAN'
             AND attention_mode <> 'HUMAN' THEN NULL
           ELSE assigned_user_id
         END,
         assigned_at = CASE
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) <> 'HUMAN' THEN NULL
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) = 'HUMAN'
             AND attention_mode <> 'HUMAN' THEN NULL
           ELSE assigned_at
         END,
         assignment_source = CASE
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) <> 'HUMAN' THEN NULL
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) = 'HUMAN'
             AND attention_mode <> 'HUMAN' THEN NULL
           ELSE assignment_source
         END,
         queue_entered_at = CASE
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) = 'HUMAN'
             AND attention_mode <> 'HUMAN' THEN now()
           WHEN $3::varchar(32) IS NOT NULL
             AND COALESCE($3::varchar(32), attention_mode) <> 'HUMAN' THEN NULL
           ELSE queue_entered_at
         END,
         archived_at = CASE
           WHEN COALESCE($2, thread_status) = 'ARCHIVED' THEN now()
           WHEN $2 IS NOT NULL AND $2 <> 'ARCHIVED' THEN NULL
           ELSE archived_at
         END,
         closed_at = CASE
           WHEN COALESCE($2, thread_status) = 'CLOSED' THEN now()
           WHEN $2 IS NOT NULL AND $2 <> 'CLOSED' THEN NULL
           ELSE closed_at
         END,
         updated_at = now()
       WHERE session_id = $1`,
      sessionId,
      input.threadStatus,
      input.attentionMode,
      input.threadStage,
      input.stageControlJson,
    );
  }

  async setThreadFlowIfNull(
    sessionId: string,
    flowValue: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE threads SET thread_flow = $1, updated_at = now()
       WHERE session_id = $2 AND thread_flow IS NULL`,
      flowValue,
      sessionId,
    );
  }

  async archiveThreadFields(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    // Limpia asignación y cola: un hilo archivado no debe contar como carga activa.
    await client.$executeRawUnsafe(
      `UPDATE threads
       SET
         thread_status = 'ARCHIVED',
         archived_at = now(),
         assigned_user_id = NULL,
         assigned_at = NULL,
         assignment_source = NULL,
         last_assigned_user_id = COALESCE(last_assigned_user_id, assigned_user_id),
         queue_entered_at = NULL,
         updated_at = now()
       WHERE session_id = $1`,
      sessionId,
    );
  }

  async reopenThreadFields(
    sessionId: string,
    openedAt: Date,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE threads
       SET
         thread_status = 'OPEN',
         attention_mode = 'HUMAN',
         thread_stage = 'delegado_humano',
         opened_at = $2::timestamptz,
         assigned_user_id = NULL,
         assigned_at = NULL,
         assignment_source = NULL,
         last_assigned_user_id = COALESCE(last_assigned_user_id, assigned_user_id),
         queue_entered_at = $2::timestamptz,
         paused_at = NULL,
         archived_at = NULL,
         closed_at = NULL,
         metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('reopenedAt', $2::timestamptz, 'openedManually', true),
         updated_at = now()
       WHERE session_id = $1`,
      sessionId,
      openedAt,
    );
  }
}
