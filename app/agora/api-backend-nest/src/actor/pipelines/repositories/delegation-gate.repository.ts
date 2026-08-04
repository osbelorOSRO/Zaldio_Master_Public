import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export type ThreadDelegationRow = {
  threadId: string;
  sessionId: string;
  actorExternalId: string;
  objectType: string;
  sourceChannel: string | null;
  threadStatus: string | null;
  attentionMode: string | null;
  threadStage: string | null;
  displayName: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  city: string | null;
  actorScore: string | null;
  actorLifecycleState: string | null;
  actorLifecycleUpdatedAt: Date | null;
};

@Injectable()
export class DelegationGateRepository {
  findLatestLifecycleState(
    tx: Prisma.TransactionClient,
    actorExternalId: string,
  ) {
    return tx.actor_lifecycle.findFirst({
      where: { actor_external_id: actorExternalId },
      orderBy: { occurred_at: 'desc' },
      select: { state: true },
    });
  }

  /**
   * `simplificaInputGated` (corrección 2026-08-01): `simplifica_checkpoints`
   * no tiene `model` en schema.prisma (mismo criterio que
   * `simplifica_flow_catalog`/`simplifica_text_catalog`), así que este LEFT
   * JOIN es crudo — antes esta consulta era un `tx.threads.findFirst`
   * tipado; se pasó a `$queryRawUnsafe` solo para poder traer esta columna
   * en la misma consulta sin una segunda ida a la base por mensaje.
   */
  async findThreadForControl(
    tx: Prisma.TransactionClient,
    actorExternalId: string,
    objectType: string,
  ): Promise<{
    session_id: string;
    thread_status: string | null;
    attention_mode: string | null;
    thread_stage: string | null;
    awaiting_first_incoming_delegate: boolean;
    simplifica_input_gated: boolean;
  } | null> {
    const rows = await tx.$queryRawUnsafe<
      Array<{
        session_id: string;
        thread_status: string | null;
        attention_mode: string | null;
        thread_stage: string | null;
        awaiting_first_incoming_delegate: boolean;
        simplifica_input_gated: boolean | null;
      }>
    >(
      `
      SELECT
        t.session_id,
        t.thread_status,
        t.attention_mode,
        t.thread_stage,
        t.awaiting_first_incoming_delegate,
        cp.input_gated AS simplifica_input_gated
      FROM threads t
      LEFT JOIN simplifica_checkpoints cp ON cp.session_id = t.session_id
      WHERE t.actor_external_id = $1 AND t.object_type = $2
      ORDER BY t.updated_at DESC
      LIMIT 1
      `,
      actorExternalId,
      objectType,
    );
    const row = rows[0];
    if (!row) return null;
    return {
      ...row,
      simplifica_input_gated: row.simplifica_input_gated === true,
    };
  }

  async clearAwaitingFirstIncomingDelegate(
    tx: Prisma.TransactionClient,
    sessionId: string,
  ): Promise<void> {
    await tx.threads.update({
      where: { session_id: sessionId },
      data: { awaiting_first_incoming_delegate: false, updated_at: new Date() },
    });
  }

  // raw: LATERAL JOIN para actor_lifecycle más reciente + actor_score en un solo query
  findThreadDelegationRow(
    tx: Prisma.TransactionClient,
    sessionId: string,
  ): Promise<ThreadDelegationRow[]> {
    return tx.$queryRawUnsafe(
      `
      SELECT
        t.id AS "threadId",
        t.session_id AS "sessionId",
        t.actor_external_id AS "actorExternalId",
        t.object_type AS "objectType",
        t.source_channel AS "sourceChannel",
        t.thread_status AS "threadStatus",
        t.attention_mode AS "attentionMode",
        t.thread_stage AS "threadStage",
        COALESCE(c.display_name, 'Nuevo') AS "displayName",
        c.phone AS "phone",
        c.email AS "email",
        c.notes AS "notes",
        c.city AS "city",
        sc.score::text AS "actorScore",
        lc.state::text AS "actorLifecycleState",
        lc.occurred_at AS "actorLifecycleUpdatedAt"
      FROM threads t
      LEFT JOIN meta_inbox_contacts c
        ON c.actor_external_id = t.actor_external_id
       AND c.object_type = t.object_type
      LEFT JOIN actor_score sc
        ON sc.actor_external_id = t.actor_external_id
      LEFT JOIN LATERAL (
        SELECT al.state, al.occurred_at
        FROM actor_lifecycle al
        WHERE al.actor_external_id = t.actor_external_id
        ORDER BY al.occurred_at DESC
        LIMIT 1
      ) lc ON true
      WHERE t.session_id = $1
      LIMIT 1
    `,
      sessionId,
    ) as Promise<ThreadDelegationRow[]>;
  }
}
