import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MessageNormalizerService } from './message-normalizer.service';
import { DelegationGateRepository } from '../repositories/delegation-gate.repository';

export type LifecycleState = 'NEW' | 'CHURNED' | 'QUALIFIED' | 'BLOCKED' | null;

export type DelegationControlState = {
  blocked: boolean;
  reason: string | null;
  sessionId: string | null;
  threadStatus: string | null;
  attentionMode: string | null;
  threadStage: string | null;
  awaitingFirstIncomingDelegate: boolean;
  simplificaInputGated: boolean;
};

@Injectable()
export class DelegationGateService {
  static readonly DELEGATION_BLOCKING_ATTENTION_MODES = new Set([
    'HUMAN',
    'SYSTEM',
  ]);
  static readonly DELEGATION_BLOCKING_THREAD_STATUSES = new Set(['CLOSED']);

  constructor(
    private readonly normalizer: MessageNormalizerService,
    private readonly repo: DelegationGateRepository,
  ) {}

  isInboxMessageEvent(eventType: string | undefined): boolean {
    const eventKind = String(eventType || '').replace(/^messaging\./, '');
    return (
      eventKind === 'message' ||
      eventKind === 'message_echo' ||
      eventKind === 'postback' ||
      eventKind === 'reaction' ||
      eventKind === 'unsupported'
    );
  }

  isDelegableIncomingEvent(
    provider: string | undefined,
    eventType: string | undefined,
    direction: 'INCOMING' | 'OUTGOING' | 'SYSTEM',
  ): boolean {
    const normalizedProvider = String(provider || 'META').toUpperCase();
    if (
      normalizedProvider !== 'META' &&
      normalizedProvider !== 'BAILEYS' &&
      normalizedProvider !== 'FCA'
    )
      return false;
    const eventKind = String(eventType || '').replace(/^messaging\./, '');
    return eventKind === 'message' && direction === 'INCOMING';
  }

  async getLatestLifecycleState(
    tx: Prisma.TransactionClient,
    actorExternalId: string,
  ): Promise<LifecycleState> {
    const row = await this.repo.findLatestLifecycleState(tx, actorExternalId);
    return (row?.state as LifecycleState) ?? null;
  }

  async getDelegationControlState(
    tx: Prisma.TransactionClient,
    actorExternalId: string,
    objectType: string,
  ): Promise<DelegationControlState> {
    const row = await this.repo.findThreadForControl(
      tx,
      actorExternalId,
      objectType,
    );

    const sessionId = row?.session_id ?? null;
    const threadStatus = row?.thread_status ?? null;
    const attentionMode = row?.attention_mode ?? null;
    const threadStage = row?.thread_stage ?? null;
    const awaitingFirstIncomingDelegate =
      row?.awaiting_first_incoming_delegate === true;
    const simplificaInputGated = row?.simplifica_input_gated === true;

    if (awaitingFirstIncomingDelegate) {
      return {
        blocked: true,
        reason: 'awaiting_first_incoming_delegate',
        sessionId,
        threadStatus,
        attentionMode,
        threadStage,
        awaitingFirstIncomingDelegate,
        simplificaInputGated,
      };
    }

    if (
      threadStatus &&
      DelegationGateService.DELEGATION_BLOCKING_THREAD_STATUSES.has(
        threadStatus,
      )
    ) {
      return {
        blocked: true,
        reason: `thread_status_${threadStatus.toLowerCase()}`,
        sessionId,
        threadStatus,
        attentionMode,
        threadStage,
        awaitingFirstIncomingDelegate,
        simplificaInputGated,
      };
    }

    if (
      attentionMode &&
      DelegationGateService.DELEGATION_BLOCKING_ATTENTION_MODES.has(
        attentionMode,
      )
    ) {
      return {
        blocked: true,
        reason: `attention_mode_${attentionMode.toLowerCase()}`,
        sessionId,
        threadStatus,
        attentionMode,
        threadStage,
        awaitingFirstIncomingDelegate,
        simplificaInputGated,
      };
    }

    // Gate de entrada de evaluación (corrección 2026-08-01, transversal a
    // los 4 trámites — ver SimplificaCommercialCheckRepository.
    // syncCheckpointActiveEvaluation/SimplificaEvaluationCompletionService.
    // ensureCallback): mientras SIMPLIFICA tiene una evaluación de
    // elegibilidad en curso para este hilo, ningún mensaje entrante se
    // delega — se persiste igual (el panel lo ve), pero nunca dispara un
    // commit que pueda pisar el estado de la evaluación en curso. Solo
    // aplica cuando el hilo realmente está en manos de SIMPLIFICA
    // (attentionMode ya validado arriba); un hilo con otro attentionMode no
    // debería tener el gate activo, pero el chequeo es independiente por
    // las dudas.
    if (attentionMode === 'SIMPLIFICA' && simplificaInputGated) {
      return {
        blocked: true,
        reason: 'simplifica_input_gated',
        sessionId,
        threadStatus,
        attentionMode,
        threadStage,
        awaitingFirstIncomingDelegate,
        simplificaInputGated,
      };
    }

    return {
      blocked: false,
      reason: null,
      sessionId,
      threadStatus,
      attentionMode,
      threadStage,
      awaitingFirstIncomingDelegate,
      simplificaInputGated,
    };
  }

  async clearAwaitingFirstIncomingDelegate(
    tx: Prisma.TransactionClient,
    sessionId: string,
  ): Promise<void> {
    await this.repo.clearAwaitingFirstIncomingDelegate(tx, sessionId);
  }

  async buildThreadDelegationPayload(
    tx: Prisma.TransactionClient,
    env: Record<string, unknown>,
    delegationControl: {
      sessionId: string | null;
      threadStatus: string | null;
      attentionMode: string | null;
      threadStage: string | null;
    },
  ): Promise<Record<string, unknown>> {
    const payload = (env?.['payload'] as Record<string, unknown>) || {};
    const eventKind =
      String(env?.['eventType'] || '').replace(/^messaging\./, '') || 'unknown';
    const direction = this.normalizer.resolveDirection(payload, eventKind);
    const media = this.normalizer.extractIncomingMedia(payload);
    const contentText = this.normalizer.resolveVisibleContentText(
      payload,
      eventKind,
      media,
    );
    const mediaCaption = this.normalizer.resolveIncomingMediaCaption(
      payload,
      media,
      contentText,
    );
    const sourceChannel = this.resolveDelegationSourceChannel(
      env,
      payload,
      eventKind,
    );
    const messageType = this.normalizer.resolveMessageType(eventKind, media);
    const senderType = this.normalizer.resolveSenderType(direction);
    const structuredPayload = this.normalizer.resolveStructuredPayload(
      payload,
      eventKind,
    );
    const sessionId = String(delegationControl.sessionId || '');

    const threadRows = await this.repo.findThreadDelegationRow(tx, sessionId);
    const thread = threadRows[0] || null;

    return {
      externalEventId: env['externalEventId'],
      actorExternalId: env['actorExternalId'],
      sessionId,
      occurredAt: env['occurredAt'],
      provider: env['provider'],
      objectType: env['objectType'],
      threadStatus: delegationControl.threadStatus,
      attentionMode: delegationControl.attentionMode,
      threadStage: delegationControl.threadStage,
      payload,
      thread: thread
        ? {
            ...thread,
            actorLifecycleUpdatedAt:
              thread.actorLifecycleUpdatedAt?.toISOString?.() || null,
          }
        : null,
      contact: thread
        ? {
            displayName: thread.displayName,
            phone: thread.phone,
            email: thread.email,
            city: thread.city,
            notes: thread.notes,
          }
        : null,
      actor: {
        actorExternalId: env['actorExternalId'],
        objectType: env['objectType'],
        score: thread?.actorScore ?? null,
        lifecycleState: thread?.actorLifecycleState ?? null,
        lifecycleUpdatedAt:
          thread?.actorLifecycleUpdatedAt?.toISOString?.() || null,
      },
      message: {
        externalEventId: env['externalEventId'],
        messageExternalId:
          (payload?.['message'] as Record<string, unknown>)?.['mid'] || null,
        eventKind,
        direction,
        senderType,
        messageType,
        sourceChannel,
        contentText,
        structuredPayload,
        media: media
          ? {
              mediaType: media.mediaType,
              mediaUrl: media.mediaUrl,
              caption: mediaCaption,
            }
          : null,
      },
    };
  }

  private resolveDelegationSourceChannel(
    env: Record<string, unknown>,
    payload: Record<string, unknown>,
    eventKind: string,
  ): string {
    const provider = String(env['provider'] || '').toUpperCase();
    const objectType = String(env['objectType'] || '').toUpperCase();

    if (provider === 'BAILEYS' || objectType === 'WHATSAPP') {
      return 'baileys_whatsapp';
    }

    if (provider === 'FCA') {
      return payload['marketplace'] ? 'fca_marketplace' : 'fca_facebook';
    }

    if (provider === 'META' && objectType === 'INSTAGRAM') {
      return 'instagram_dm';
    }

    if (provider === 'META') {
      return 'meta_page';
    }

    const sourceChannel = this.normalizer.resolveSourceChannel(
      payload,
      eventKind,
    );
    return sourceChannel || 'inbox_dm';
  }
}
