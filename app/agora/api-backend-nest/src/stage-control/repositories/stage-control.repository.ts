import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export type HistoryRow = {
  id: string;
  session_id: string;
  stage: string;
  nota: string | null;
  selected_option: string | null;
  next_stage: string | null;
  action: string;
  status: string;
  created_by: number | null;
  created_at: Date;
  updated_at: Date;
};

export type StageOptionRow = {
  id: string;
  nuevo_stage: string;
  es_fallback: boolean;
};

const HISTORY_SELECT = `id::text, session_id, stage, nota, selected_option, next_stage,
              action, status, created_by, created_at, updated_at`;
export type StageControlClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class StageControlRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  findThreadStage(
    sessionId: string,
    client: StageControlClient = this.prisma,
  ): Promise<{ thread_stage: string }[]> {
    return client.$queryRawUnsafe<{ thread_stage: string }[]>(
      `SELECT thread_stage FROM threads WHERE session_id = $1 LIMIT 1`,
      sessionId,
    );
  }

  findHistoryBySession(sessionId: string): Promise<HistoryRow[]> {
    return this.prisma.$queryRawUnsafe<HistoryRow[]>(
      `SELECT ${HISTORY_SELECT}
       FROM thread_stage_history
       WHERE session_id = $1
       ORDER BY id::bigint ASC`,
      sessionId,
    );
  }

  findStageOptions(stage: string): Promise<StageOptionRow[]> {
    return this.prisma.$queryRawUnsafe<StageOptionRow[]>(
      `SELECT id::text, nuevo_stage, es_fallback
       FROM stage_templates
       WHERE stage_actual = $1 AND activo = true
       ORDER BY id ASC`,
      stage,
    );
  }

  findThreadExists(
    sessionId: string,
    client: StageControlClient = this.prisma,
  ): Promise<{ session_id: string }[]> {
    return client.$queryRawUnsafe<{ session_id: string }[]>(
      `SELECT session_id FROM threads WHERE session_id = $1 LIMIT 1`,
      sessionId,
    );
  }

  findActiveEntry(
    sessionId: string,
    stage: string,
    client: StageControlClient = this.prisma,
  ): Promise<HistoryRow[]> {
    return client.$queryRawUnsafe<HistoryRow[]>(
      `SELECT ${HISTORY_SELECT}
       FROM thread_stage_history
       WHERE session_id = $1 AND stage = $2
         AND status IN ('pendiente', 'nota_guardada')
       ORDER BY id::bigint DESC
       LIMIT 1`,
      sessionId,
      stage,
    );
  }

  findAdvancedTransitionEntry(
    sessionId: string,
    stage: string,
    selectedOption: string,
    nextStage: string,
    client: StageControlClient = this.prisma,
  ): Promise<{ id: string }[]> {
    return client.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id::text
       FROM thread_stage_history
       WHERE session_id = $1
         AND stage = $2
         AND selected_option = $3
         AND next_stage = $4
         AND action = 'avanzar'
         AND status = 'avanzado'
       ORDER BY id::bigint DESC
       LIMIT 1`,
      sessionId,
      stage,
      selectedOption,
      nextStage,
    );
  }

  findPendingEntry(
    sessionId: string,
    stage: string,
    client: StageControlClient = this.prisma,
  ): Promise<{ id: string }[]> {
    return client.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id::text
       FROM thread_stage_history
       WHERE session_id = $1
         AND stage = $2
         AND status IN ('pendiente', 'nota_guardada')
       ORDER BY id::bigint DESC
       LIMIT 1`,
      sessionId,
      stage,
    );
  }

  findLatestArchivedEntry(sessionId: string): Promise<HistoryRow[]> {
    return this.prisma.$queryRawUnsafe<HistoryRow[]>(
      `SELECT id::text, stage, nota FROM thread_stage_history
       WHERE session_id = $1 AND status = 'archivado'
       ORDER BY id::bigint DESC LIMIT 1`,
      sessionId,
    );
  }

  findTransitionTemplate(
    currentStage: string,
    selectedOption: string,
  ): Promise<{ id: string }[]> {
    return this.prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id::text FROM stage_templates
       WHERE stage_actual = $1 AND nuevo_stage = $2 AND activo = true
       LIMIT 1`,
      currentStage,
      selectedOption,
    );
  }

  async updateHistoryNota(id: string, nota: string): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `UPDATE thread_stage_history
       SET nota = $1, status = 'nota_guardada', updated_at = now()
       WHERE id = $2`,
      nota,
      BigInt(id),
    );
  }

  async insertHistoryNota(
    sessionId: string,
    stage: string,
    nota: string,
    userId: number,
  ): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO thread_stage_history
         (session_id, stage, nota, action, status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, 'avanzar', 'nota_guardada', $4, now(), now())`,
      sessionId,
      stage,
      nota,
      userId,
    );
  }

  async updateHistoryAdvance(
    id: string,
    selectedOption: string,
    nextStage: string,
    client: StageControlClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE thread_stage_history
       SET selected_option = $1, next_stage = $2, action = 'avanzar',
           status = 'avanzado', updated_at = now()
       WHERE id = $3`,
      selectedOption,
      nextStage,
      BigInt(id),
    );
  }

  async insertHistoryAdvance(
    sessionId: string,
    currentStage: string,
    selectedOption: string,
    nextStage: string,
    userId: number,
    client: StageControlClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `INSERT INTO thread_stage_history
         (session_id, stage, selected_option, next_stage, action, status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'avanzar', 'avanzado', $5, now(), now())`,
      sessionId,
      currentStage,
      selectedOption,
      nextStage,
      userId,
    );
  }

  async updateThreadStageIfCurrent(
    sessionId: string,
    expectedStage: string,
    nextStage: string,
    client: StageControlClient = this.prisma,
  ): Promise<number> {
    return client.$executeRawUnsafe(
      `UPDATE threads
       SET thread_stage = $1, updated_at = now()
       WHERE session_id = $2 AND thread_stage = $3`,
      nextStage,
      sessionId,
      expectedStage,
    );
  }

  async setThreadFlowIfNull(
    sessionId: string,
    flowValue: string,
    client: StageControlClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `UPDATE threads SET thread_flow = $1, updated_at = now()
       WHERE session_id = $2 AND thread_flow IS NULL`,
      flowValue,
      sessionId,
    );
  }

  async insertHistoryPending(
    sessionId: string,
    stage: string,
    userId: number,
    client: StageControlClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `INSERT INTO thread_stage_history
         (session_id, stage, action, status, created_by, created_at, updated_at)
       VALUES ($1, $2, 'avanzar', 'pendiente', $3, now(), now())`,
      sessionId,
      stage,
      userId,
    );
  }

  async updateHistoryAction(
    id: string,
    nota: string | null,
    action: string,
    status: string,
  ): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `UPDATE thread_stage_history
       SET nota = COALESCE($1, nota), action = $2, status = $3, updated_at = now()
       WHERE id = $4`,
      nota,
      action,
      status,
      BigInt(id),
    );
  }

  async insertHistoryAction(
    sessionId: string,
    stage: string,
    nota: string | null,
    action: string,
    status: string,
    userId: number,
  ): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO thread_stage_history
         (session_id, stage, nota, action, status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now(), now())`,
      sessionId,
      stage,
      nota,
      action,
      status,
      userId,
    );
  }

  async updateHistoryUnarchive(id: string, newStatus: string): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `UPDATE thread_stage_history
       SET status = $1, action = 'avanzar', updated_at = now()
       WHERE id = $2`,
      newStatus,
      BigInt(id),
    );
  }
}
