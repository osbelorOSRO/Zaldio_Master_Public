import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { LateResultRejectReason } from '../services/late-result-guard.types';

export type ProcessedEventOutcome = 'applied' | 'discarded';

export type ProcessedEventRow = {
  eventId: string;
  sessionId: string;
  commercialCheckId: string | null;
  processedAt: Date;
  outcome: ProcessedEventOutcome;
  reason: LateResultRejectReason | null;
};

const COLUMNS = `
  event_id AS "eventId",
  session_id AS "sessionId",
  commercial_check_id AS "commercialCheckId",
  processed_at AS "processedAt",
  outcome,
  reason
`;

export interface InsertProcessedEventInput {
  readonly eventId: string;
  readonly sessionId: string;
  readonly commercialCheckId: string | null;
  readonly outcome: ProcessedEventOutcome;
  readonly reason: LateResultRejectReason | null;
}

export type InsertProcessedEventOutcome =
  { outcome: 'inserted'; row: ProcessedEventRow } | { outcome: 'duplicate' };

/**
 * Ledger de idempotencia de resultados de evaluación (TASK-023, migración
 * 20260719000700, diseño técnico SIMPLIFICA v3 sección 9.4 — validación 6
 * "el eventId no fue procesado"; corregido por la migración
 * 20260728030000 tras una condición de carrera confirmada en vivo —
 * ver docstring de esa migración). `insertIfNew` es la ÚNICA operación de
 * escritura — nunca hay UPDATE, un evento procesado es un hecho consumado.
 *
 * `event_id` NO es más la primary key: solo es único entre filas
 * `outcome='applied'` (índice parcial `simplifica_processed_events_applied_uq`)
 * — así nunca se reenvía dos veces un resultado genuinamente entregado.
 * `outcome='discarded'` puede repetirse libremente para el mismo event_id
 * (son auditoría de resultados tardíos, sección 9.4 "se ignora y audita") y
 * jamás bloquea el registro de una entrega real que todavía esté en curso.
 */
@Injectable()
export class SimplificaProcessedEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * `INSERT ... ON CONFLICT (event_id) WHERE outcome='applied' DO NOTHING`.
   * Solo puede haber conflicto si YA existe una fila `applied` con este
   * mismo `eventId` — el llamador debe tratarlo como `ALREADY_PROCESSED` y
   * no reaplicar ningún efecto. Insertar una fila `discarded` nunca
   * conflictúa (no participa del índice parcial), así que auditar un
   * descarte jamás pisa ni bloquea una entrega real.
   */
  async insertIfNew(
    input: InsertProcessedEventInput,
  ): Promise<InsertProcessedEventOutcome> {
    const rows = await this.prisma.$queryRawUnsafe<ProcessedEventRow[]>(
      `
      INSERT INTO simplifica_processed_events (
        event_id, session_id, commercial_check_id, outcome, reason
      ) VALUES (
        $1, $2, $3::uuid, $4, $5
      )
      ON CONFLICT (event_id) WHERE outcome = 'applied' DO NOTHING
      RETURNING ${COLUMNS}
      `,
      input.eventId,
      input.sessionId,
      input.commercialCheckId,
      input.outcome,
      input.reason,
    );
    if (rows[0]) {
      return { outcome: 'inserted', row: rows[0] };
    }
    return { outcome: 'duplicate' };
  }

  /**
   * Lectura directa por eventId — usada como guarda previa para no reenviar
   * un resultado ya entregado (late-result-guard.service.ts). Filtra a
   * `outcome='applied'`: una fila `discarded` para el mismo eventId NO
   * significa "ya procesado", significa "un intento anterior fue
   * rechazado" — no debe frenar un intento genuino en curso.
   */
  async findByEventId(eventId: string): Promise<ProcessedEventRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<ProcessedEventRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_processed_events WHERE event_id = $1 AND outcome = 'applied'`,
      eventId,
    );
    return rows[0] ?? null;
  }
}
