import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ThreadEventService, ThreadEventInput } from './thread-event.service';
import { ThreadQueryService } from './thread-query.service';
import { ThreadNotificationService } from './thread-notification.service';
import { ThreadAssignmentUseCase } from './thread-assignment-usecase.service';
import { ThreadRepository } from '../repositories/thread.repository';
import type {
  ThreadRow,
  ThreadControlSnapshot,
  ThreadSelectorInput,
} from './thread-domain.types';

type FcaThreadMetadata = {
  remoteParticipantReachable?: boolean;
  channelCapability?: string | null;
};

/**
 * Comandos de escritura sobre el estado de control de un thread: transiciones
 * nombradas (archive/close/transferToHuman/changeStage/patchStageControl),
 * el motor generico updateThreadControl y el ciclo de reapertura/creacion manual.
 */
@Injectable()
export class ThreadControlUseCase {
  constructor(
    private readonly repo: ThreadRepository,
    private readonly threadEvent: ThreadEventService,
    private readonly query: ThreadQueryService,
    private readonly notification: ThreadNotificationService,
    private readonly assignmentUseCase: ThreadAssignmentUseCase,
  ) {}

  async ensureWhatsappThreadForContact(
    actorExternalId: string,
  ): Promise<ThreadRow> {
    const normalizedActor = String(actorExternalId || '').trim();
    if (!normalizedActor.endsWith('@s.whatsapp.net')) {
      throw new BadRequestException(
        'Solo se puede preparar thread para contactos WhatsApp/Baileys con JID telefonico',
      );
    }

    const txResult = await this.repo.runInTransaction(async (tx) => {
      const contact = await this.repo.findWhatsappContact(normalizedActor, tx);
      if (!contact) {
        throw new BadRequestException('whatsapp_contact_not_found');
      }
      await this.repo.lockWhatsappContact(normalizedActor, tx);

      const openThread = await this.repo.findOpenOrArchivedThreadByActor(
        normalizedActor,
        tx,
      );

      if (openThread?.session_id) {
        const current =
          (
            await this.repo.findThreadRowBySessionId(openThread.session_id, tx)
          )[0] ?? null;
        if (!current) {
          throw new InternalServerErrorException(
            `whatsapp_thread_prepare_failed:${openThread.session_id}`,
          );
        }

        if (current.threadStatus === 'OPEN') {
          return {
            sessionId: openThread.session_id,
            thread: current,
            effect: 'noop' as const,
          };
        }

        const reopenedAt = new Date();
        await this.repo.resumeArchivedThread(openThread.session_id, tx);
        const existing =
          (
            await this.repo.findThreadRowBySessionId(openThread.session_id, tx)
          )[0] ?? null;
        if (!existing) {
          throw new InternalServerErrorException(
            `whatsapp_thread_prepare_failed:${openThread.session_id}`,
          );
        }

        await this.threadEvent.recordThreadEvent(
          {
            sessionId: existing.sessionId,
            threadId: existing.threadId,
            actorExternalId: existing.actorExternalId,
            objectType: existing.objectType,
            eventType: 'THREAD_REOPENED',
            eventSource: 'HUMAN',
            fromValue: current.threadStatus,
            toValue: existing.threadStatus,
            provider: 'BAILEYS',
            sourceChannel: existing.sourceChannel,
            metadata: {
              openedFromAgenda: true,
              resumedFromAgenda: true,
              attentionMode: existing.attentionMode,
              threadStage: existing.threadStage,
            },
            occurredAt: reopenedAt,
          },
          tx,
        );

        return {
          sessionId: openThread.session_id,
          thread: existing,
          effect: 'resumed' as const,
        };
      }

      const baseSessionId = `BAILEYS:WHATSAPP:${normalizedActor}`;
      const existingCount = await this.repo.countThreadsByActor(
        normalizedActor,
        tx,
      );
      const sessionId =
        existingCount > 0
          ? `${baseSessionId}:${existingCount + 1}`.slice(0, 255)
          : baseSessionId;

      await this.repo.upsertWhatsappThread(sessionId, normalizedActor, tx);
      await this.repo.ensureQueueEnteredAt(sessionId, tx);

      const created =
        (await this.repo.findThreadRowBySessionId(sessionId, tx))[0] ?? null;
      if (!created) {
        throw new InternalServerErrorException(
          `whatsapp_thread_prepare_failed:${sessionId}`,
        );
      }

      await this.threadEvent.recordThreadEvent(
        {
          sessionId: created.sessionId,
          threadId: created.threadId,
          actorExternalId: created.actorExternalId,
          objectType: created.objectType,
          eventType: 'THREAD_CREATED',
          eventSource: 'HUMAN',
          toValue: created.threadStatus,
          provider: 'BAILEYS',
          sourceChannel: created.sourceChannel,
          metadata: {
            openedFromAgenda: true,
            attentionMode: created.attentionMode,
            threadStage: created.threadStage,
          },
          dedupeKey: `THREAD_CREATED:${created.sessionId}`,
        },
        tx,
      );

      return { sessionId, thread: created, effect: 'created' as const };
    });

    if (txResult.effect === 'noop') {
      return txResult.thread;
    }

    await this.query.invalidateThreadCache(txResult.sessionId);

    const finalThread =
      (await this.assignmentUseCase.maybeAutoAssignThread(
        txResult.sessionId,
      )) ?? txResult.thread;
    await this.notification.notifyThreadRowUpsert(finalThread);
    return finalThread;
  }

  async updateThreadControl(
    sessionId: string,
    input: {
      threadStatus?: string;
      attentionMode?: string;
      threadStage?: string;
      stageControl?: Record<string, unknown>;
    },
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'HUMAN',
  ): Promise<{
    ok: boolean;
    threadStatus: string;
    attentionMode: string;
    threadStage: string;
    stageControl: Record<string, unknown> | null;
  }> {
    const {
      before: thread,
      after: updated,
      changed,
    } = await this.repo.runInTransaction(async (tx) => {
      const before =
        (await this.repo.findThreadSnapshotBySessionId(sessionId, tx))[0] ??
        null;
      if (!before) {
        throw new NotFoundException(`session_not_found:${sessionId}`);
      }

      const hasStageControlPatch =
        !!input.stageControl && Object.keys(input.stageControl).length > 0;
      const threadStatusChanged =
        input.threadStatus !== undefined &&
        input.threadStatus !== before.threadStatus;
      const attentionModeChanged =
        input.attentionMode !== undefined &&
        input.attentionMode !== before.attentionMode;
      const threadStageChanged =
        input.threadStage !== undefined &&
        input.threadStage !== before.threadStage;

      if (
        !threadStatusChanged &&
        !attentionModeChanged &&
        !threadStageChanged &&
        !hasStageControlPatch
      ) {
        return { before, after: before, changed: false as const };
      }

      if (
        input.attentionMode === 'HUMAN' &&
        before.objectType === 'FACEBOOK' &&
        String(before.sourceChannel || '')
          .toLowerCase()
          .startsWith('fca_')
      ) {
        const threadRow =
          (await this.repo.findThreadRowBySessionId(sessionId, tx))[0] ?? null;
        if (!threadRow) {
          throw new NotFoundException(`session_not_found:${sessionId}`);
        }
        this.assertFcaHumanReactivationAllowed(threadRow);
      }

      await this.repo.updateThreadControlFields(
        sessionId,
        {
          threadStatus: input.threadStatus ?? null,
          attentionMode: input.attentionMode ?? null,
          threadStage: input.threadStage ?? null,
          stageControlJson: input.stageControl
            ? JSON.stringify(input.stageControl)
            : null,
        },
        tx,
      );

      if (input.threadStage) {
        const flowValue = (
          {
            intencion_ofertas: 'offers_first',
            intencion_requisitos: 'precheck_first',
            intencion_humano: 'handoff_human',
          } as Record<string, string>
        )[input.threadStage];
        if (flowValue) {
          await this.repo.setThreadFlowIfNull(sessionId, flowValue, tx);
        }
      }

      const after =
        (await this.repo.findThreadSnapshotBySessionId(sessionId, tx))[0] ??
        null;
      if (!after) {
        throw new NotFoundException(`session_not_found:${sessionId}`);
      }

      const baseEvent: Pick<
        ThreadEventInput,
        | 'sessionId'
        | 'threadId'
        | 'actorExternalId'
        | 'objectType'
        | 'eventSource'
        | 'sourceChannel'
      > = {
        sessionId,
        threadId: after.threadId,
        actorExternalId: after.actorExternalId,
        objectType: after.objectType,
        eventSource,
        sourceChannel: after.sourceChannel,
      };

      if (input.threadStatus && input.threadStatus !== before.threadStatus) {
        await this.threadEvent.recordThreadEvent(
          {
            ...baseEvent,
            eventType: 'THREAD_STATUS_CHANGED',
            fromValue: before.threadStatus,
            toValue: after.threadStatus,
            metadata: {
              attentionMode: after.attentionMode,
              threadStage: after.threadStage,
              stageControl: after.stageControl,
            },
          },
          tx,
        );
      }

      if (input.attentionMode && input.attentionMode !== before.attentionMode) {
        await this.threadEvent.recordThreadEvent(
          {
            ...baseEvent,
            eventType: 'ATTENTION_MODE_CHANGED',
            fromValue: before.attentionMode,
            toValue: after.attentionMode,
            metadata: {
              threadStatus: after.threadStatus,
              threadStage: after.threadStage,
              stageControl: after.stageControl,
            },
          },
          tx,
        );
      }

      if (input.threadStage && input.threadStage !== before.threadStage) {
        await this.threadEvent.recordThreadEvent(
          {
            ...baseEvent,
            eventType: 'THREAD_STAGE_CHANGED',
            fromValue: before.threadStage,
            toValue: after.threadStage,
            metadata: {
              threadStatus: after.threadStatus,
              attentionMode: after.attentionMode,
              stageControl: after.stageControl,
            },
          },
          tx,
        );
      }

      return { before, after, changed: true as const };
    });

    if (!changed) {
      return {
        ok: true,
        threadStatus: updated.threadStatus,
        attentionMode: updated.attentionMode,
        threadStage: updated.threadStage,
        stageControl: updated.stageControl,
      };
    }

    await this.query.invalidateThreadCache(sessionId);

    let threadToNotify: ThreadControlSnapshot = updated;
    if (
      input.attentionMode === 'HUMAN' &&
      thread.attentionMode !== 'HUMAN' &&
      updated.assignedUserId == null
    ) {
      const autoAssigned =
        await this.assignmentUseCase.maybeAutoAssignThread(sessionId);
      if (autoAssigned) {
        threadToNotify = this.notification.toThreadSnapshot(autoAssigned);
      }
    }

    await this.notification.notifyThreadUpsert(threadToNotify);

    return {
      ok: true,
      threadStatus: threadToNotify.threadStatus,
      attentionMode: threadToNotify.attentionMode,
      threadStage: threadToNotify.threadStage,
      stageControl: threadToNotify.stageControl,
    };
  }

  // ── Comandos de transición nombrados ────────────────────────────────────────
  // Cada uno valida el estado anterior y delega la escritura/eventos/cache/
  // websocket al motor genérico de updateThreadControl.

  /** Archiva un thread: sale de bandeja principal, sigue vivo (puede recibir mensajes). */
  async archiveThread(
    sessionId: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'HUMAN',
  ): Promise<ThreadRow> {
    const { thread: archived, changed } = await this.repo.runInTransaction(
      async (tx) => {
        const current =
          (await this.repo.findThreadRowBySessionId(sessionId, tx))[0] ?? null;
        if (!current) {
          throw new NotFoundException(`session_not_found:${sessionId}`);
        }
        if (current.threadStatus === 'CLOSED') {
          throw new BadRequestException(
            'No se puede archivar un thread CLOSED.',
          );
        }
        if (current.threadStatus === 'ARCHIVED') {
          return { thread: current, changed: false as const };
        }

        await this.repo.archiveThreadFields(current.sessionId, tx);

        const next =
          (
            await this.repo.findThreadRowBySessionId(current.sessionId, tx)
          )[0] ?? null;
        if (!next) {
          throw new InternalServerErrorException(
            `thread_archive_failed:${current.sessionId}`,
          );
        }

        await this.threadEvent.recordThreadEvent(
          {
            sessionId: next.sessionId,
            threadId: next.threadId,
            actorExternalId: next.actorExternalId,
            objectType: next.objectType,
            eventType: 'THREAD_STATUS_CHANGED',
            eventSource,
            fromValue: current.threadStatus,
            toValue: next.threadStatus,
            sourceChannel: next.sourceChannel,
            metadata: {
              attentionMode: next.attentionMode,
              threadStage: next.threadStage,
            },
          },
          tx,
        );

        return { thread: next, changed: true as const };
      },
    );

    if (!changed) {
      return archived;
    }

    await this.query.invalidateThreadCache(archived.sessionId);

    await this.notification.notifyThreadRowUpsert(archived);

    return archived;
  }

  /** Cierra la atención. Requiere que el caller ya haya validado el lead result (como hoy). */
  async closeThread(
    sessionId: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'HUMAN',
  ): Promise<ThreadControlSnapshot> {
    const current = await this.query.getThreadSnapshot(sessionId);
    if (!current) throw new NotFoundException(`session_not_found:${sessionId}`);
    if (current.threadStatus === 'CLOSED') return current;

    await this.updateThreadControl(
      sessionId,
      { threadStatus: 'CLOSED' },
      eventSource,
    );
    const updated = await this.query.getThreadSnapshot(sessionId);
    if (!updated) throw new NotFoundException(`session_not_found:${sessionId}`);
    return updated;
  }

  /** Pasa el control del thread a un agente humano (no cambia thread_status). */
  async transferToHuman(
    sessionId: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'N8N',
  ): Promise<ThreadControlSnapshot> {
    const current = await this.query.getThreadSnapshot(sessionId);
    if (!current) throw new NotFoundException(`session_not_found:${sessionId}`);
    if (current.threadStatus === 'CLOSED') {
      throw new BadRequestException(
        'No se puede transferir a humano un thread CLOSED.',
      );
    }

    await this.updateThreadControl(
      sessionId,
      { attentionMode: 'HUMAN' },
      eventSource,
    );
    const updated = await this.query.getThreadSnapshot(sessionId);
    if (!updated) throw new NotFoundException(`session_not_found:${sessionId}`);
    return updated;
  }

  /** Cambia la etapa (stage) conversacional del thread. */
  async changeThreadStage(
    sessionId: string,
    threadStage: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'N8N',
  ): Promise<ThreadControlSnapshot> {
    const current = await this.query.getThreadSnapshot(sessionId);
    if (!current) throw new NotFoundException(`session_not_found:${sessionId}`);
    if (current.threadStatus === 'CLOSED') {
      throw new BadRequestException(
        'No se puede cambiar el stage de un thread CLOSED.',
      );
    }

    await this.updateThreadControl(sessionId, { threadStage }, eventSource);
    const updated = await this.query.getThreadSnapshot(sessionId);
    if (!updated) throw new NotFoundException(`session_not_found:${sessionId}`);
    return updated;
  }

  /** Mergea un patch parcial de stageControl (JSON) sin tocar status/attentionMode/stage. */
  async patchStageControl(
    sessionId: string,
    patch: Record<string, unknown>,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'N8N',
  ): Promise<ThreadControlSnapshot> {
    const current = await this.query.getThreadSnapshot(sessionId);
    if (!current) throw new NotFoundException(`session_not_found:${sessionId}`);

    await this.updateThreadControl(
      sessionId,
      { stageControl: patch },
      eventSource,
    );
    const updated = await this.query.getThreadSnapshot(sessionId);
    if (!updated) throw new NotFoundException(`session_not_found:${sessionId}`);
    return updated;
  }

  async reopenThread(sessionId: string): Promise<ThreadRow> {
    const openedAt = new Date();
    const { thread: reopened, changed } = await this.repo.runInTransaction(
      async (tx) => {
        const current =
          (await this.repo.findThreadRowBySessionId(sessionId, tx))[0] ?? null;
        if (!current) {
          throw new NotFoundException(`session_not_found:${sessionId}`);
        }
        if (
          current.threadStatus === 'OPEN' &&
          current.attentionMode === 'HUMAN'
        ) {
          return { thread: current, changed: false as const };
        }
        if (current.threadStatus !== 'ARCHIVED') {
          throw new BadRequestException(
            'Solo se puede retomar un thread ARCHIVED. Un thread CLOSED no se reutiliza; se debe crear una nueva atencion.',
          );
        }
        this.assertMetaReopenAllowed(current);
        this.assertFcaHumanReactivationAllowed(current);

        await this.repo.reopenThreadFields(current.sessionId, openedAt, tx);

        const next =
          (
            await this.repo.findThreadRowBySessionId(current.sessionId, tx)
          )[0] ?? null;
        if (!next) {
          throw new InternalServerErrorException(
            `thread_reopen_failed:${current.sessionId}`,
          );
        }

        await this.threadEvent.recordThreadEvent(
          {
            sessionId: next.sessionId,
            threadId: next.threadId,
            actorExternalId: next.actorExternalId,
            objectType: next.objectType,
            eventType: 'THREAD_REOPENED',
            eventSource: 'HUMAN',
            fromValue: current.threadStatus,
            toValue: next.threadStatus,
            sourceChannel: next.sourceChannel,
            metadata: {
              attentionMode: next.attentionMode,
              threadStage: next.threadStage,
            },
            occurredAt: openedAt,
          },
          tx,
        );

        return { thread: next, changed: true as const };
      },
    );

    if (!changed) {
      return reopened;
    }

    await this.query.invalidateThreadCache(reopened.sessionId);

    const finalThread =
      (await this.assignmentUseCase.maybeAutoAssignThread(
        reopened.sessionId,
      )) ?? reopened;
    await this.notification.notifyThreadRowUpsert(finalThread);

    return finalThread;
  }

  private assertFcaHumanReactivationAllowed(thread: ThreadRow): void {
    if (thread.objectType !== 'FACEBOOK') {
      return;
    }

    const sourceChannel = String(thread.sourceChannel || '').toLowerCase();
    if (!sourceChannel.startsWith('fca_')) {
      return;
    }

    const fcaMetadata = this.getFcaMetadata(thread.metadata);
    if (
      fcaMetadata?.remoteParticipantReachable === false ||
      fcaMetadata?.channelCapability === 'SELLER_ONLY'
    ) {
      throw new BadRequestException(
        'No se puede reactivar atencion humana en un thread FCA cuyo actor ya abandono el grupo.',
      );
    }
  }

  private assertMetaReopenAllowed(thread: ThreadRow): void {
    const sourceChannel = String(thread.sourceChannel || '').toLowerCase();
    if (
      sourceChannel === 'meta_page' ||
      sourceChannel === 'instagram_dm' ||
      thread.objectType === 'INSTAGRAM'
    ) {
      throw new BadRequestException(
        'No se puede reabrir un thread Fanpage/Instagram una vez cerrado o archivado.',
      );
    }
  }

  private getFcaMetadata(metadata: unknown): FcaThreadMetadata | null {
    if (!metadata || typeof metadata !== 'object') {
      return null;
    }

    const value = (metadata as Record<string, unknown>).fca;
    if (!value || typeof value !== 'object') {
      return null;
    }

    return value as FcaThreadMetadata;
  }

  async updateThreadControlForAutomation(input: {
    sessionId?: string;
    actorExternalId?: string;
    objectType?: string;
    threadStatus?: string;
    attentionMode?: string;
    threadStage?: string;
    stageControl?: Record<string, unknown>;
  }): Promise<{
    ok: boolean;
    threadStatus: string;
    attentionMode: string;
    threadStage: string;
    stageControl: Record<string, unknown> | null;
    sessionId: string;
    thread: ThreadRow | null;
  }> {
    const sessionId = await this.query.resolveSessionIdForAutomation(
      input as ThreadSelectorInput,
    );
    const result = await this.updateThreadControl(
      sessionId,
      {
        threadStatus: input.threadStatus,
        attentionMode: input.attentionMode,
        threadStage: input.threadStage,
        stageControl: input.stageControl,
      },
      'N8N',
    );
    const thread = await this.query.getThreadRow(sessionId);

    return { ...result, sessionId, thread };
  }
}
