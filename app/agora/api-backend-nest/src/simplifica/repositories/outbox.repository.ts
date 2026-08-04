import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { OutboxStatus } from '../constants/outbox.constants';

export interface SimplificaOutboxRow {
  actionId: string;
  sessionId: string;
  actionType: string;
  payload: Record<string, unknown>;
  idempotencyKey: string | null;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAt: Date;
  lastAttemptAt: Date | null;
  createdAt: Date;
  deliveredAt: Date | null;
  sequence: number;
}

@Injectable()
export class SimplificaOutboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Claims ready rows atomically. A crashed worker's stale lease is reclaimed;
  // downstream idempotency keys remain the final protection against repeats.
  async claimReady(
    limit: number,
    staleInFlightSeconds: number,
  ): Promise<SimplificaOutboxRow[]> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<SimplificaOutboxRow[]>(
        `WITH ready AS (
           SELECT action_id FROM simplifica_outbox
           WHERE (status IN ('pending', 'failed') AND next_attempt_at <= now())
              OR (status = 'in_flight' AND updated_at <= now() - ($1::int * interval '1 second'))
           ORDER BY created_at, sequence, action_id
           FOR UPDATE SKIP LOCKED
           LIMIT $2
         ), claimed AS (
           UPDATE simplifica_outbox o SET
             status = 'in_flight', attempts = o.attempts + 1,
             updated_at = now()
           FROM ready WHERE o.action_id = ready.action_id
           RETURNING o.action_id AS "actionId", o.session_id AS "sessionId",
             o.action_type AS "actionType", o.payload, o.idempotency_key AS "idempotencyKey",
             o.status, o.attempts, o.next_attempt_at AS "nextAttemptAt",
             o.updated_at AS "lastAttemptAt", o.created_at AS "createdAt",
             o.delivered_at AS "deliveredAt", o.sequence
         )
         SELECT * FROM claimed
         ORDER BY "createdAt", sequence, "actionId"`,
        staleInFlightSeconds,
        limit,
      );
      return rows;
    });
  }

  async complete(
    actionId: string,
    status: 'delivered' | 'failed' | 'dead_letter',
    nextAttemptAt?: Date,
  ): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `UPDATE simplifica_outbox SET status = $2::varchar,
         next_attempt_at = COALESCE($3::timestamptz, next_attempt_at),
         delivered_at = CASE WHEN $2::varchar = 'delivered' THEN now() ELSE delivered_at END,
         updated_at = now()
       WHERE action_id = $1::uuid AND status = 'in_flight'`,
      actionId,
      status,
      nextAttemptAt ?? null,
    );
  }
}
