import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ThreadService } from '../meta-inbox/services/thread.service';
import { SaveNoteDto } from './dto/save-note.dto';
import { AdvanceStageDto } from './dto/advance-stage.dto';
import { StageActionDto } from './dto/stage-action.dto';
import {
  StageControlRepository,
  HistoryRow,
  StageControlClient,
} from './repositories/stage-control.repository';

@Injectable()
export class StageControlService {
  private readonly logger = new Logger(StageControlService.name);

  constructor(
    private readonly repo: StageControlRepository,
    private readonly threadService: ThreadService,
  ) {}

  async getThreadStageControl(sessionId: string): Promise<{
    session_id: string;
    stage_actual: string;
    historial: HistoryRow[];
  }> {
    const threadRows = await this.repo.findThreadStage(sessionId);
    if (!threadRows[0]) {
      throw new NotFoundException(`thread_not_found:${sessionId}`);
    }

    const historial = await this.repo.findHistoryBySession(sessionId);

    return {
      session_id: sessionId,
      stage_actual: threadRows[0].thread_stage,
      historial,
    };
  }

  async getStageOptions(stage: string): Promise<{
    stage: string;
    options: {
      id: string;
      label: string;
      next_stage: string;
      type: 'normal' | 'fallback';
    }[];
  }> {
    const rows = await this.repo.findStageOptions(stage);

    return {
      stage,
      options: rows.map((r) => ({
        id: r.id,
        label: r.nuevo_stage,
        next_stage: r.nuevo_stage,
        type: r.es_fallback ? 'fallback' : 'normal',
      })),
    };
  }

  async saveNote(
    sessionId: string,
    dto: SaveNoteDto,
    userId: number,
  ): Promise<{ ok: boolean }> {
    await this.assertThreadExists(sessionId);

    const active = await this.findActiveEntry(sessionId, dto.stage);

    if (active) {
      await this.repo.updateHistoryNota(active.id, dto.nota);
    } else {
      await this.repo.insertHistoryNota(sessionId, dto.stage, dto.nota, userId);
    }

    return { ok: true };
  }

  async advanceStage(
    sessionId: string,
    dto: AdvanceStageDto,
    userId: number,
  ): Promise<{
    ok: boolean;
    previous_stage: string;
    selected_option: string;
    next_stage: string;
    stage_actual: string;
  }> {
    await this.assertThreadExists(sessionId);

    // Validate transition exists in stage_templates
    const templateRows = await this.repo.findTransitionTemplate(
      dto.current_stage,
      dto.selected_option,
    );

    if (!templateRows[0]) {
      throw new BadRequestException(
        `transition_not_found:${dto.current_stage}->${dto.selected_option}`,
      );
    }

    const nextStage = dto.selected_option;
    await this.repo.runInTransaction(async (tx) => {
      const threadRows = await this.repo.findThreadStage(sessionId, tx);
      const currentThreadStage = threadRows[0]?.thread_stage;
      if (!currentThreadStage) {
        throw new NotFoundException(`thread_not_found:${sessionId}`);
      }

      const isIdempotentRetry = await this.isCompletedTransition(
        sessionId,
        dto.current_stage,
        dto.selected_option,
        nextStage,
        currentThreadStage,
        tx,
      );
      if (isIdempotentRetry) return;

      if (currentThreadStage !== dto.current_stage) {
        throw new ConflictException(
          `stage_conflict:${sessionId}:${dto.current_stage}->${currentThreadStage}`,
        );
      }

      const active = await this.findActiveEntry(
        sessionId,
        dto.current_stage,
        tx,
      );
      if (active) {
        await this.repo.updateHistoryAdvance(
          active.id,
          dto.selected_option,
          nextStage,
          tx,
        );
      } else {
        await this.repo.insertHistoryAdvance(
          sessionId,
          dto.current_stage,
          dto.selected_option,
          nextStage,
          userId,
          tx,
        );
      }

      const updated = await this.repo.updateThreadStageIfCurrent(
        sessionId,
        dto.current_stage,
        nextStage,
        tx,
      );
      if (updated === 0) {
        throw new ConflictException(
          `stage_conflict:${sessionId}:${dto.current_stage}->${nextStage}`,
        );
      }

      const flowValue = this.resolveInitialThreadFlow(nextStage);
      if (flowValue) {
        await this.repo.setThreadFlowIfNull(sessionId, flowValue, tx);
      }

      await this.repo.insertHistoryPending(sessionId, nextStage, userId, tx);
    });

    await this.threadService.invalidateThreadCache(sessionId);
    const snapshot = await this.threadService.getThreadSnapshot(sessionId);
    if (snapshot) {
      void this.threadService.notifyThreadUpsert(snapshot).catch((error) => {
        this.logger.warn(
          `stage_control_notify_failed sessionId=${sessionId} error=${error instanceof Error ? error.message : String(error)}`,
        );
      });
    }

    return {
      ok: true,
      previous_stage: dto.current_stage,
      selected_option: dto.selected_option,
      next_stage: nextStage,
      stage_actual: nextStage,
    };
  }

  async executeAction(
    sessionId: string,
    dto: StageActionDto,
    userId: number,
  ): Promise<{ ok: boolean }> {
    await this.assertThreadExists(sessionId);

    const statusMap: Record<string, string> = {
      cerrar: 'cerrado',
      archivar: 'archivado',
    };
    const finalStatus = statusMap[dto.action] ?? dto.action;

    const active = await this.findActiveEntry(sessionId, dto.current_stage);

    if (active) {
      await this.repo.updateHistoryAction(
        active.id,
        dto.nota ?? null,
        dto.action,
        finalStatus,
      );
    } else {
      await this.repo.insertHistoryAction(
        sessionId,
        dto.current_stage,
        dto.nota ?? null,
        dto.action,
        finalStatus,
        userId,
      );
    }

    await this.threadService.invalidateThreadCache(sessionId);
    const snapshot = await this.threadService.getThreadSnapshot(sessionId);
    if (snapshot) void this.threadService.notifyThreadUpsert(snapshot);

    return { ok: true };
  }

  async unarchiveStage(
    sessionId: string,
    _userId: number,
  ): Promise<{ ok: boolean }> {
    await this.assertThreadExists(sessionId);

    const rows = await this.repo.findLatestArchivedEntry(sessionId);

    if (!rows[0]) throw new NotFoundException('no_archived_entry');

    const entry = rows[0];
    const newStatus = entry.nota ? 'nota_guardada' : 'pendiente';

    await this.repo.updateHistoryUnarchive(entry.id, newStatus);

    await this.threadService.invalidateThreadCache(sessionId);
    const snapshot = await this.threadService.getThreadSnapshot(sessionId);
    if (snapshot) void this.threadService.notifyThreadUpsert(snapshot);

    return { ok: true };
  }

  private async assertThreadExists(sessionId: string): Promise<void> {
    const rows = await this.repo.findThreadExists(sessionId);
    if (!rows[0]) throw new NotFoundException(`thread_not_found:${sessionId}`);
  }

  private async findActiveEntry(
    sessionId: string,
    stage: string,
    client?: StageControlClient,
  ): Promise<HistoryRow | null> {
    const rows = await this.repo.findActiveEntry(sessionId, stage, client);
    return rows[0] ?? null;
  }

  private resolveInitialThreadFlow(nextStage: string): string | null {
    return (
      (
        {
          intencion_ofertas: 'offers_first',
          intencion_requisitos: 'precheck_first',
          intencion_humano: 'handoff_human',
        } as Record<string, string>
      )[nextStage] ?? null
    );
  }

  private async isCompletedTransition(
    sessionId: string,
    currentStage: string,
    selectedOption: string,
    nextStage: string,
    currentThreadStage: string,
    client: StageControlClient,
  ): Promise<boolean> {
    if (currentThreadStage !== nextStage) return false;

    const [advanced, pending] = await Promise.all([
      this.repo.findAdvancedTransitionEntry(
        sessionId,
        currentStage,
        selectedOption,
        nextStage,
        client,
      ),
      this.repo.findPendingEntry(sessionId, nextStage, client),
    ]);

    return Boolean(advanced[0] && pending[0]);
  }
}
