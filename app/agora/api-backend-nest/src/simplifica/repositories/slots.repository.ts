import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { SlotType } from '../constants/slot.constants';

export type SlotRow = {
  slotId: string;
  sessionId: string;
  slotType: SlotType;
  rawValue: string;
  normalizedValue: unknown;
  fingerprint: string;
  correctionCount: number;
  createdAt: Date;
  updatedAt: Date;
};

const SLOT_COLUMNS = `
  slot_id AS "slotId",
  session_id AS "sessionId",
  slot_type AS "slotType",
  raw_value AS "rawValue",
  normalized_value AS "normalizedValue",
  fingerprint,
  correction_count AS "correctionCount",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

@Injectable()
export class SimplificaSlotsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findBySessionAndType(
    sessionId: string,
    slotType: SlotType,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<SlotRow | null> {
    const rows = await client.$queryRawUnsafe<SlotRow[]>(
      `SELECT ${SLOT_COLUMNS} FROM simplifica_slots WHERE session_id = $1 AND slot_type = $2 LIMIT 1`,
      sessionId,
      slotType,
    );
    return rows[0] ?? null;
  }

  async findAllBySession(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<SlotRow[]> {
    return client.$queryRawUnsafe<SlotRow[]>(
      `SELECT ${SLOT_COLUMNS} FROM simplifica_slots WHERE session_id = $1`,
      sessionId,
    );
  }

  /**
   * Upsert por (session_id, slot_type) — una fila por slot, es el valor
   * vigente. `wasCorrection` incrementa `correction_count` para trazabilidad.
   */
  async upsert(
    input: {
      sessionId: string;
      slotType: SlotType;
      rawValue: string;
      normalizedValue: unknown;
      fingerprint: string;
      wasCorrection: boolean;
    },
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<SlotRow> {
    const rows =
      input.slotType === 'telefono'
        ? await this.upsertTelefonoSlot(input, client)
        : await this.upsertScalarSlot(input, client);
    return rows[0];
  }

  private upsertScalarSlot(
    input: {
      sessionId: string;
      slotType: SlotType;
      rawValue: string;
      normalizedValue: unknown;
      fingerprint: string;
      wasCorrection: boolean;
    },
    client: PrismaService | Prisma.TransactionClient,
  ): Promise<SlotRow[]> {
    return client.$queryRawUnsafe<SlotRow[]>(
      `
      INSERT INTO simplifica_slots (
        session_id, slot_type, raw_value, normalized_value, fingerprint, correction_count
      ) VALUES (
        $1, $2, $3, $4::jsonb, $5, CASE WHEN $6::boolean THEN 1 ELSE 0 END
      )
      ON CONFLICT (session_id, slot_type) WHERE slot_type <> 'telefono'
      DO UPDATE SET
        raw_value = EXCLUDED.raw_value,
        normalized_value = EXCLUDED.normalized_value,
        fingerprint = EXCLUDED.fingerprint,
        correction_count = simplifica_slots.correction_count
          + CASE WHEN $6::boolean THEN 1 ELSE 0 END,
        updated_at = now()
      RETURNING ${SLOT_COLUMNS}
      `,
      input.sessionId,
      input.slotType,
      input.rawValue,
      JSON.stringify(input.normalizedValue),
      input.fingerprint,
      input.wasCorrection,
    );
  }

  private upsertTelefonoSlot(
    input: {
      sessionId: string;
      slotType: SlotType;
      rawValue: string;
      normalizedValue: unknown;
      fingerprint: string;
      wasCorrection: boolean;
    },
    client: PrismaService | Prisma.TransactionClient,
  ): Promise<SlotRow[]> {
    return client.$queryRawUnsafe<SlotRow[]>(
      `
      INSERT INTO simplifica_slots (
        session_id, slot_type, raw_value, normalized_value, fingerprint, correction_count
      ) VALUES (
        $1, $2, $3, $4::jsonb, $5, CASE WHEN $6::boolean THEN 1 ELSE 0 END
      )
      ON CONFLICT (session_id, slot_type, fingerprint) DO UPDATE SET
        raw_value = EXCLUDED.raw_value,
        normalized_value = EXCLUDED.normalized_value,
        updated_at = now()
      RETURNING ${SLOT_COLUMNS}
      `,
      input.sessionId,
      input.slotType,
      input.rawValue,
      JSON.stringify(input.normalizedValue),
      input.fingerprint,
      input.wasCorrection,
    );
  }
}
