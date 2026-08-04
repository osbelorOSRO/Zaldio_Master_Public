import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { ThreadEventService } from './thread-event.service';
import {
  IThreadGateway,
  THREAD_GATEWAY,
} from '../interfaces/thread-gateway.interface';
import {
  CommercialCheckRow,
  ConversationMemorySnapshotRow,
  ConversationalTurnRepository,
} from '../repositories/conversational-turn.repository';
import {
  N8nCommercialCheckCreateDto,
  N8nCommercialCheckUpdateDto,
} from '../dto/n8n-commercial-check.dto';
import {
  N8nCommandResultDto,
  N8nExecutionStepResultDto,
  N8nStageTransitionDto,
  N8nTurnContextEnsureDto,
  N8nTurnRunClaimDto,
  N8nTurnEffectResultV1Dto,
  N8nTurnResolutionPersistV1Dto,
  N8nRagTurnResponsePersistDto,
} from '../dto/n8n-rag-turn.dto';
import { CacheService } from '../../cache/cache.service';
import {
  LeadSalesAnalysisService,
  SalesAnalysisRow,
} from './lead-sales-analysis.service';

const RAG_TURN_REQUEST_CACHE_TTL_SECONDS = 6 * 60 * 60;

type RagTurnMessage = {
  messageId: string;
  direction: 'INCOMING' | 'OUTGOING';
  text: string;
  createdAt: string;
};

type RagTurnRequestPayload = {
  schemaVersion: 'v0';
  requestId: string;
  context: Record<string, unknown>;
};

type RagTurnInput = {
  currentMessageId: string;
  rawText: string | null;
  normalizedText: string;
  mediaText: string | null;
  inputCompleteness:
    'text_available' | 'media_text_available' | 'text_and_media_text_available';
  normalizationErrors: string[];
};

type EnsureCommercialChecksInput = {
  sessionId: string;
  currentMessageId?: string;
  includeSystem?: boolean;
  rawText?: string | null;
  normalizedText?: string | null;
  mediaText?: string | null;
  executionMode?: 'legacy' | 'shadow' | 'canary' | 'v3';
};

export type ConversationMemoryPatch = {
  expectedRevision: number;
  operations: Array<{
    operation:
      | 'set_active_goal'
      | 'upsert_known_data'
      | 'open_question'
      | 'resolve_question'
      | 'set_do_not_ask'
      | 'set_active_menu'
      | 'clear_active_menu'
      | 'set_pending_operation'
      | 'clear_pending_operation';
    key?: string;
    value?: Record<string, unknown> | null;
    evidenceMessageIds?: string[];
    canonicalRef?: string;
  }>;
};

@Injectable()
export class ConversationalTurnService {
  constructor(
    private readonly threadEvents: ThreadEventService,
    @Inject(THREAD_GATEWAY)
    private readonly threadGateway: IThreadGateway,
    private readonly repo: ConversationalTurnRepository,
    private readonly cache: CacheService,
    private readonly leadAnalysis: LeadSalesAnalysisService,
  ) {}

  async buildRagTurnRequest(input: {
    sessionId: string;
    currentMessageId?: string;
    includeSystem?: boolean;
    messageTextOverrides?: Record<string, string>;
    turnInputOverride?: RagTurnInput;
  }): Promise<RagTurnRequestPayload> {
    const sessionId = String(input.sessionId || '').trim();
    if (!sessionId) throw new BadRequestException('sessionId_required');

    const [snapshot, messages, checks, leadAnalysis] = await Promise.all([
      this.threadGateway.getThreadSnapshot(sessionId),
      this.threadEvents.listMessages(sessionId, input.includeSystem === true),
      this.repo.listLatestCommercialChecks(sessionId),
      this.leadAnalysis.findBySession(sessionId),
    ]);
    if (!snapshot)
      throw new NotFoundException(`session_not_found:${sessionId}`);

    const projectedMessages = messages
      .filter(
        (message) =>
          message.direction === 'INCOMING' || message.direction === 'OUTGOING',
      )
      .map<RagTurnMessage>((message) => ({
        messageId: this.messageId(
          message.externalEventId,
          message.messageExternalId,
        ),
        direction: message.direction as 'INCOMING' | 'OUTGOING',
        text: this.messageText(message, input.messageTextOverrides),
        createdAt: new Date(message.occurredAt).toISOString(),
      }))
      .filter(
        (message) =>
          message.text.length > 0 && !this.isMediaPlaceholder(message.text),
      );

    if (!projectedMessages.length) {
      throw new BadRequestException('thread_has_no_text_messages');
    }

    const currentMessageId =
      input.currentMessageId ||
      [...projectedMessages]
        .reverse()
        .find((message) => message.direction === 'INCOMING')?.messageId;
    if (!currentMessageId) {
      throw new BadRequestException('current_incoming_message_not_found');
    }
    if (
      !projectedMessages.some(
        (message) =>
          message.messageId === currentMessageId &&
          message.direction === 'INCOMING',
      )
    ) {
      throw new BadRequestException(
        'currentMessageId_must_reference_incoming_message',
      );
    }

    const threadVersion = projectedMessages.length;
    const requestId = this.requestId(
      sessionId,
      currentMessageId,
      threadVersion,
    );
    const currentMessage = projectedMessages.find(
      (message) => message.messageId === currentMessageId,
    );
    const turnInput =
      input.turnInputOverride ??
      this.buildTurnInput({
        currentMessageId,
        rawText: currentMessage?.text ?? null,
        normalizedText: currentMessage?.text ?? '',
        mediaText: null,
      });
    const cacheKey = this.cacheKey({
      sessionId,
      currentMessageId,
      includeSystem: input.includeSystem === true,
      projectedMessages,
      snapshot,
      checks,
      leadAnalysis,
      turnInput,
    });
    const cached = await this.cache.get<RagTurnRequestPayload>(cacheKey);
    if (cached) return cached;

    const context = {
      sessionId,
      threadVersion,
      currentMessageId,
      turnInput,
      messages: projectedMessages,
      thread: {
        threadStage: snapshot.threadStage,
        threadFlow: snapshot.threadFlow ?? null,
        attentionMode: snapshot.attentionMode,
        threadStatus: snapshot.threadStatus,
        turnCount: projectedMessages.filter(
          (message) => message.direction === 'INCOMING',
        ).length,
      },
      commercialChecks: this.projectCommercialChecks(checks),
      commercialIntent: {},
      activeOffer: snapshot.stageControl?.['currentOfferId']
        ? {
            currentOfferId: snapshot.stageControl['currentOfferId'],
            modo: snapshot.stageControl['modo'] ?? null,
            offerEventId: snapshot.stageControl['offerEventId'] ?? null,
          }
        : null,
      leadAnalysis: this.projectLeadAnalysis(leadAnalysis),
      previousInterpretation: null,
      capabilities: this.capabilities(),
    };

    const payload: RagTurnRequestPayload = {
      schemaVersion: 'v0',
      requestId,
      context,
    };

    await this.cache.set(cacheKey, payload, RAG_TURN_REQUEST_CACHE_TTL_SECONDS);
    return payload;
  }

  createCommercialCheck(input: N8nCommercialCheckCreateDto) {
    return this.repo.createCommercialCheck(input);
  }

  async ensureCommercialChecksAndBuildRagTurnRequest(
    input: EnsureCommercialChecksInput,
  ): Promise<RagTurnRequestPayload> {
    const sessionId = String(input.sessionId || '').trim();
    if (!sessionId) throw new BadRequestException('sessionId_required');

    const [snapshot, checks] = await Promise.all([
      this.threadGateway.getThreadSnapshot(sessionId),
      this.repo.listLatestCommercialChecks(sessionId),
    ]);
    if (!snapshot)
      throw new NotFoundException(`session_not_found:${sessionId}`);

    const text = this.combineTextForExtraction([
      input.normalizedText,
      input.rawText,
      input.mediaText,
    ]);
    const stageActual = String(snapshot.threadStage || '').trim();
    const rut = this.extractRut(text);
    const lines = this.extractPhoneLines(text);

    if (rut) {
      const currentRutCheck = this.latestCheck(checks, 'rut');
      const currentRutSubject = this.asRecord(currentRutCheck?.subject);
      if (currentRutSubject?.['rut'] !== rut) {
        await this.repo.createCommercialCheck({
          sessionId,
          checkType: 'rut',
          subject: { rut },
          stageActual,
          idempotencyKey: `commercial-check:${sessionId}:rut:${rut}`,
          operationMode: input.executionMode ?? 'legacy',
        });
      }
    }

    const rutForLines =
      rut ??
      String(
        this.asRecord(this.latestCheck(checks, 'rut')?.subject)?.['rut'] || '',
      ).trim();
    if (rutForLines && lines.length > 0) {
      const currentLineasCheck = this.latestCheck(checks, 'lineas');
      const currentLineasSubject = this.asRecord(currentLineasCheck?.subject);
      const currentLines = Array.isArray(currentLineasSubject?.['lines'])
        ? currentLineasSubject['lines']
        : [];
      if (JSON.stringify(currentLines) !== JSON.stringify(lines)) {
        await this.repo.createCommercialCheck({
          sessionId,
          checkType: 'lineas',
          subject: { rut: rutForLines, lines },
          stageActual,
          idempotencyKey: `commercial-check:${sessionId}:lineas:${rutForLines}:${lines.join(',')}`,
          operationMode: input.executionMode ?? 'legacy',
        });
      }
    }

    const normalizedText = String(input.normalizedText || '').trim();
    return this.buildRagTurnRequest({
      sessionId,
      currentMessageId: input.currentMessageId,
      includeSystem: input.includeSystem,
      messageTextOverrides:
        normalizedText && input.currentMessageId
          ? { [input.currentMessageId]: normalizedText }
          : undefined,
      turnInputOverride:
        normalizedText && input.currentMessageId
          ? this.buildTurnInput({
              currentMessageId: input.currentMessageId,
              rawText: input.rawText ?? null,
              normalizedText,
              mediaText: input.mediaText ?? null,
            })
          : undefined,
    });
  }

  async ensureTurnContext(input: N8nTurnContextEnsureDto) {
    const legacyPayload =
      await this.ensureCommercialChecksAndBuildRagTurnRequest(input);
    const legacyContext = this.asRecord(legacyPayload.context) ?? {};
    const thread = this.asRecord(legacyContext['thread']) ?? {};
    const turnInput = this.asRecord(legacyContext['turnInput']) ?? {};
    const commercialChecks =
      this.asRecord(legacyContext['commercialChecks']) ?? {};
    const stage = String(thread['threadStage'] || '').trim();
    const [paths, memoryRow] = await Promise.all([
      stage
        ? this.threadGateway.getStageTemplatePaths(stage)
        : Promise.resolve({ caminos: [] }),
      this.repo.getMemorySnapshot(input.sessionId),
    ]);
    const turnId = this.turnId({
      sessionId: input.sessionId,
      eventId: input.eventId,
      triggerType: input.triggerType,
      causationId: input.causationId ?? '',
    });
    const memory = this.projectMemorySnapshot(memoryRow);
    const canonicalContext = {
      schemaVersion: 'conversation-context.v1' as const,
      turnId,
      trigger: {
        type: input.triggerType,
        eventId: input.eventId,
        currentMessageId: String(legacyContext['currentMessageId'] || ''),
        causationId: input.causationId ?? null,
        occurredAt: input.occurredAt ?? null,
        executionMode: input.executionMode ?? 'shadow',
      },
      currentInput: {
        normalizedText: String(turnInput['normalizedText'] || ''),
        originalMessageType: input.originalMessageType ?? 'text',
        inputCompleteness: turnInput['inputCompleteness'] ?? 'text_available',
        textExtractionStatus: input.textExtractionStatus ?? null,
      },
      thread: {
        threadStage: thread['threadStage'] ?? null,
        threadFlow: thread['threadFlow'] ?? null,
        attentionMode: thread['attentionMode'] ?? null,
        threadStatus: thread['threadStatus'] ?? null,
        threadVersion: legacyContext['threadVersion'] ?? 0,
      },
      recentMessages: Array.isArray(legacyContext['messages'])
        ? legacyContext['messages'].slice(-40)
        : [],
      memory,
      commercialChecks,
      activeOffer: legacyContext['activeOffer'] ?? null,
      leadSignals: legacyContext['leadAnalysis'] ?? {},
      allowedStagePaths: Array.isArray(paths.caminos) ? paths.caminos : [],
      operationalAlerts: this.projectOperationalAlerts(commercialChecks),
    };
    const contextFingerprint = `sha256:${createHash('sha256')
      .update(JSON.stringify(canonicalContext))
      .digest('hex')}`;

    return {
      ...canonicalContext,
      contextFingerprint,
    };
  }

  async applyMemoryPatch(input: {
    sessionId: string;
    turnId: string;
    resolutionId: string;
    patch: ConversationMemoryPatch;
    tx?: Prisma.TransactionClient;
  }) {
    const current = this.projectMemorySnapshot(
      await this.repo.getMemorySnapshot(input.sessionId, input.tx),
    );
    if (current.revision !== input.patch.expectedRevision) {
      throw new ConflictException('memory_revision_conflict');
    }

    const next = JSON.parse(JSON.stringify(current)) as typeof current;
    for (const operation of input.patch.operations) {
      this.assertMemoryEvidence(operation);
      const key = String(operation.key || '').trim();
      switch (operation.operation) {
        case 'set_active_goal':
          if (!operation.value)
            throw new BadRequestException('memory_active_goal_required');
          next.activeGoal = {
            ...operation.value,
            evidenceMessageIds: operation.evidenceMessageIds ?? [],
          };
          break;
        case 'upsert_known_data': {
          if (!key || !operation.value)
            throw new BadRequestException('memory_known_data_required');
          const status = String(operation.value['status'] || '');
          if (
            ![
              'hypothesis',
              'received',
              'validated',
              'evaluated',
              'rejected',
            ].includes(status)
          ) {
            throw new BadRequestException('memory_known_data_status_invalid');
          }
          if (
            ['validated', 'evaluated', 'rejected'].includes(status) &&
            !operation.canonicalRef
          ) {
            throw new BadRequestException('memory_canonical_ref_required');
          }
          next.knownData[key] = {
            ...operation.value,
            evidenceMessageIds: operation.evidenceMessageIds ?? [],
            canonicalRef: operation.canonicalRef ?? null,
          };
          break;
        }
        case 'open_question':
          if (!key) throw new BadRequestException('memory_question_required');
          if (
            next.doNotAsk.includes(key) ||
            next.resolvedQuestions.some(
              (question) => this.asRecord(question)?.['key'] === key,
            )
          ) {
            throw new BadRequestException('memory_question_already_resolved');
          }
          next.openQuestions = [
            ...next.openQuestions.filter(
              (question) => this.asRecord(question)?.['key'] !== key,
            ),
            {
              key,
              askedAtTurnId: input.turnId,
              status: 'open',
              evidenceMessageIds: operation.evidenceMessageIds ?? [],
            },
          ];
          break;
        case 'resolve_question':
          if (!key) throw new BadRequestException('memory_question_required');
          next.openQuestions = next.openQuestions.filter(
            (question) => this.asRecord(question)?.['key'] !== key,
          );
          next.resolvedQuestions = [
            ...next.resolvedQuestions.filter(
              (question) => this.asRecord(question)?.['key'] !== key,
            ),
            {
              key,
              resolvedAtTurnId: input.turnId,
              evidenceMessageIds: operation.evidenceMessageIds ?? [],
              canonicalRef: operation.canonicalRef ?? null,
            },
          ];
          if (!next.doNotAsk.includes(key)) next.doNotAsk.push(key);
          break;
        case 'set_do_not_ask':
          if (!key) throw new BadRequestException('memory_key_required');
          if (!next.doNotAsk.includes(key)) next.doNotAsk.push(key);
          break;
        case 'set_active_menu':
          next.activeMenu = operation.value ?? null;
          break;
        case 'clear_active_menu':
          next.activeMenu = null;
          break;
        case 'set_pending_operation':
          next.pendingOperation = operation.value ?? null;
          break;
        case 'clear_pending_operation':
          next.pendingOperation = null;
          break;
      }
    }

    const updated = await this.repo.compareAndSetMemorySnapshot({
      sessionId: input.sessionId,
      expectedRevision: input.patch.expectedRevision,
      activeGoal: next.activeGoal,
      knownData: next.knownData,
      openQuestions: next.openQuestions,
      resolvedQuestions: next.resolvedQuestions,
      doNotAsk: next.doNotAsk,
      activeMenu: next.activeMenu,
      pendingOperation: next.pendingOperation,
      lastResolutionId: input.resolutionId,
      client: input.tx,
    });
    if (!updated) throw new ConflictException('memory_revision_conflict');
    return this.projectMemorySnapshot(updated);
  }

  async claimTurnRun(input: N8nTurnRunClaimDto) {
    const result = await this.repo.claimTurnRun({
      ...input,
      leaseTtlSeconds: input.leaseTtlSeconds ?? 60,
    });
    if (result.disposition === 'conflict') {
      throw new ConflictException('turn_context_fingerprint_conflict');
    }
    return result;
  }

  async transitionStage(input: N8nStageTransitionDto) {
    if (!input.effectId.startsWith(`${input.turnId}:`)) {
      throw new BadRequestException('effect_id_must_belong_to_turn');
    }
    const result = await this.repo.runInTransaction(async (tx) => {
      const transition = await this.repo.transitionThreadStage(input, tx);
      if (transition.disposition === 'applied') {
        await this.threadEvents.recordThreadEvent(
          {
            sessionId: input.sessionId,
            threadId: transition.threadId,
            actorExternalId: transition.actorExternalId!,
            objectType: transition.objectType!,
            eventType: 'THREAD_STAGE_CHANGED',
            eventSource: 'N8N',
            fromValue: input.expectedStage,
            toValue: input.targetStage,
            sourceChannel: transition.sourceChannel,
            metadata: {
              turnId: input.turnId,
              effectId: input.effectId,
              route: input.route ?? null,
              reasonCode: input.reasonCode ?? null,
            },
            dedupeKey: `stage-transition:${input.effectId}`,
          },
          tx as any,
        );
      }
      return transition;
    });

    if (result.disposition === 'thread_not_found') {
      throw new NotFoundException(`session_not_found:${input.sessionId}`);
    }
    if (result.disposition === 'turn_not_claimed') {
      throw new ConflictException('turn_not_claimed_or_lease_expired');
    }
    if (result.disposition === 'stale_stage') {
      throw new ConflictException({
        code: 'stage_compare_and_set_conflict',
        expectedStage: input.expectedStage,
        actualStage: result.actualStage,
      });
    }
    if (result.disposition === 'invalid_path') {
      throw new UnprocessableEntityException({
        code: 'stage_transition_not_allowed',
        expectedStage: input.expectedStage,
        targetStage: input.targetStage,
        route: input.route ?? null,
      });
    }

    await this.threadGateway.invalidateThreadCache(input.sessionId);
    const snapshot = await this.threadGateway.getThreadSnapshot(
      input.sessionId,
    );
    if (snapshot) await this.threadGateway.notifyThreadUpsert(snapshot);
    return {
      ok: true,
      disposition: result.disposition,
      sessionId: input.sessionId,
      turnId: input.turnId,
      effectId: input.effectId,
      previousStage: input.expectedStage,
      threadStage: result.actualStage,
    };
  }

  persistTurnResolution(turnId: string, input: N8nTurnResolutionPersistV1Dto) {
    const resolutionFingerprint = `sha256:${this.stableHash({
      resolutionId: input.resolutionId,
      contextFingerprint: input.contextFingerprint,
      resolverVersion: input.resolverVersion,
      interpretation: input.interpretation,
      decision: input.decision,
      memoryPatchProposal: input.memoryPatchProposal ?? null,
      validation: input.validation ?? null,
    })}`;
    return this.repo.runInTransaction(async (tx) => {
      const prepared = await this.repo.prepareTurnResolution(
        {
          turnId,
          sessionId: input.sessionId,
          resolutionId: input.resolutionId,
          resolutionFingerprint,
          contextFingerprint: input.contextFingerprint,
          resolverVersion: input.resolverVersion,
          interpretation: input.interpretation,
          decision: input.decision,
          memoryPatchProposal: input.memoryPatchProposal ?? null,
          validation: input.validation ?? null,
        },
        tx,
      );
      if (prepared.disposition === 'not_found') {
        throw new NotFoundException(`turn_not_found:${turnId}`);
      }
      if (prepared.disposition === 'context_conflict') {
        throw new ConflictException('turn_context_fingerprint_conflict');
      }
      if (prepared.disposition === 'resolution_conflict') {
        throw new ConflictException('turn_resolution_conflict');
      }
      if (prepared.disposition === 'lease_expired') {
        throw new ConflictException('turn_not_claimed_or_lease_expired');
      }
      if (prepared.disposition === 'invalid_status') {
        throw new ConflictException('turn_status_does_not_accept_resolution');
      }
      if (prepared.disposition === 'idempotent') {
        return {
          ok: true,
          disposition: 'idempotent' as const,
          turnId,
          resolutionId: input.resolutionId,
          resolutionFingerprint,
          runStatus: 'resolved',
          memory: null,
        };
      }
      const memory = input.memoryPatchProposal
        ? await this.applyMemoryPatch({
            sessionId: input.sessionId,
            turnId,
            resolutionId: input.resolutionId,
            patch: input.memoryPatchProposal,
            tx,
          })
        : null;
      return {
        ok: true,
        disposition: 'applied' as const,
        turnId,
        resolutionId: input.resolutionId,
        resolutionFingerprint,
        runStatus: 'resolved',
        memory,
      };
    });
  }

  persistEffectResult(
    turnId: string,
    effectId: string,
    input: N8nTurnEffectResultV1Dto,
  ) {
    if (!effectId.startsWith(`${turnId}:`)) {
      throw new BadRequestException('effect_id_must_belong_to_turn');
    }
    if (
      input.releaseLease === true &&
      !['completed', 'error'].includes(input.runStatus ?? '')
    ) {
      throw new BadRequestException(
        'release_lease_requires_terminal_run_status',
      );
    }
    return this.repo.runInTransaction(async (tx) => {
      const result = await this.repo.persistEffectResult(
        { turnId, effectId, ...input },
        tx,
      );
      if (result.disposition === 'not_found') {
        throw new NotFoundException(`turn_not_found:${turnId}`);
      }
      if (result.disposition === 'conflict') {
        throw new ConflictException('effect_result_conflict');
      }
      if (result.disposition === 'lease_expired') {
        throw new ConflictException('turn_not_claimed_or_lease_expired');
      }
      if (result.disposition === 'invalid_status') {
        throw new ConflictException('turn_status_does_not_accept_effects');
      }
      return {
        ok: true,
        disposition: result.disposition,
        turnId,
        effectId,
        effectType: input.effectType,
        status: input.status,
        runStatus: input.runStatus ?? null,
        leaseReleased: input.releaseLease === true,
      };
    });
  }

  async updateCommercialCheck(
    commercialCheckId: string,
    input: N8nCommercialCheckUpdateDto,
  ) {
    const updated = await this.repo.updateCommercialCheck(
      commercialCheckId,
      input,
    );
    if (!updated)
      throw new NotFoundException(
        `commercial_check_not_found:${commercialCheckId}`,
      );
    return updated;
  }

  getLatestCommercialChecks(sessionId: string) {
    return this.repo.listLatestCommercialChecks(sessionId);
  }

  persistRagTurnResponse(input: N8nRagTurnResponsePersistDto) {
    return this.repo.upsertTurnRun({
      requestId: input.requestId,
      sessionId: input.sessionId,
      threadVersion: input.threadVersion,
      messageId: input.messageId,
      ragTurnRequest: input.ragTurnRequest,
      turnInterpretation: input.turnInterpretation ?? null,
      contextDelta: input.contextDelta ?? null,
      policyDecision: input.policyDecision ?? null,
      orchestrationEnvelope: input.orchestrationEnvelope ?? null,
      executionPlan: input.executionPlan ?? null,
      validation: input.validation ?? null,
      status: input.status,
      errorCode: input.errorCode ?? null,
      errorMessage: input.errorMessage ?? null,
    });
  }

  async persistCommandResults(results: N8nCommandResultDto[]) {
    for (const result of results) {
      await this.repo.insertCommandResult(result);
    }
    return { ok: true, count: results.length };
  }

  async persistExecutionStepResults(results: N8nExecutionStepResultDto[]) {
    for (const result of results) {
      await this.repo.insertCommandResult({
        commandResultId: this.commandResultId(result),
        requestId: result.requestId,
        sessionId: result.sessionId,
        commandId: result.stepId,
        commandType: result.sourceCommandType,
        status: result.status,
        result: {
          ...(result.result ?? {}),
          ...(result.idempotencyKey
            ? { idempotencyKey: result.idempotencyKey }
            : {}),
        },
        errorCode: result.errorCode ?? null,
        errorMessage: result.errorMessage ?? null,
      });
    }
    return { ok: true, count: results.length };
  }

  private messageId(
    externalEventId: string,
    messageExternalId: string | null,
  ): string {
    return messageExternalId || externalEventId;
  }

  private messageText(
    message: {
      externalEventId: string;
      messageExternalId: string | null;
      contentText: string | null;
    },
    overrides?: Record<string, string>,
  ): string {
    const ids = [
      this.messageId(message.externalEventId, message.messageExternalId),
      message.externalEventId,
      message.messageExternalId,
    ].filter(Boolean) as string[];
    for (const id of ids) {
      const override = overrides?.[id]?.trim();
      if (override) return override;
    }
    return String(message.contentText || '').trim();
  }

  private requestId(
    sessionId: string,
    currentMessageId: string,
    threadVersion: number,
  ): string {
    return createHash('sha256')
      .update(`${sessionId}:${currentMessageId}:${threadVersion}`)
      .digest('hex')
      .slice(0, 32);
  }

  private commandResultId(input: N8nExecutionStepResultDto): string {
    return createHash('sha256')
      .update(`${input.requestId}:${input.stepId}`)
      .digest('hex')
      .slice(0, 32);
  }

  private cacheKey(input: {
    sessionId: string;
    currentMessageId: string;
    includeSystem: boolean;
    projectedMessages: RagTurnMessage[];
    snapshot: unknown;
    checks: CommercialCheckRow[];
    leadAnalysis: SalesAnalysisRow | null;
    turnInput: RagTurnInput;
  }): string {
    const signature = this.hash({
      sessionId: input.sessionId,
      currentMessageId: input.currentMessageId,
      includeSystem: input.includeSystem,
      projectedMessages: input.projectedMessages,
      turnInput: input.turnInput,
      snapshot: input.snapshot,
      leadAnalysis: input.leadAnalysis
        ? this.projectLeadAnalysis(input.leadAnalysis)
        : null,
      checks: input.checks.map((check) => ({
        commercialCheckId: check.commercialCheckId,
        checkType: check.checkType,
        subject: check.subject,
        precheckJobId: check.precheckJobId,
        status: check.status,
        stageActual: check.stageActual,
        nuevoStage: check.nuevoStage,
        result: check.result,
        updatedAt: check.updatedAt?.toISOString?.() ?? check.updatedAt,
        completedAt: check.completedAt?.toISOString?.() ?? check.completedAt,
      })),
    });
    return `rag-turn-request:v0:${signature}`;
  }

  private hash(value: unknown): string {
    return createHash('sha256')
      .update(JSON.stringify(value))
      .digest('hex')
      .slice(0, 32);
  }

  private stableHash(value: unknown): string {
    return createHash('sha256').update(this.stableJson(value)).digest('hex');
  }

  private stableJson(value: unknown): string {
    if (value === null || typeof value !== 'object') {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableJson(item)).join(',')}]`;
    }
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${this.stableJson(record[key])}`)
      .join(',')}}`;
  }

  private isMediaPlaceholder(text: string): boolean {
    return [
      '[audio]',
      '[imagen]',
      '[video]',
      '[documento]',
      '[sticker]',
      '[mensaje no soportado]',
    ].includes(text.trim().toLowerCase());
  }

  private projectLeadAnalysis(
    row: SalesAnalysisRow | null,
  ): Record<string, unknown> {
    if (!row) return {};
    return {
      leadType: row.leadType,
      ageRange: row.ageRange,
      sex: row.sex,
      customerType: row.customerType,
      purchaseIntent: row.purchaseIntent,
      result: row.result,
      verbalizationTags: row.verbalizationTags,
      verbalizationText: row.verbalizationText,
      updatedAt: row.updatedAt?.toISOString?.() ?? null,
    };
  }

  buildTurnInput(input: {
    currentMessageId: string;
    rawText: string | null;
    normalizedText: string;
    mediaText: string | null;
  }): RagTurnInput {
    const hasRawText = Boolean(input.rawText?.trim());
    const hasMediaText = Boolean(input.mediaText?.trim());
    return {
      currentMessageId: input.currentMessageId,
      rawText: input.rawText?.trim() || null,
      normalizedText: input.normalizedText.trim(),
      mediaText: input.mediaText?.trim() || null,
      inputCompleteness:
        hasRawText && hasMediaText
          ? 'text_and_media_text_available'
          : hasMediaText
            ? 'media_text_available'
            : 'text_available',
      normalizationErrors: [],
    };
  }

  private capabilities(): Record<string, unknown> {
    return {
      backendCommands: [
        'persist_context_delta',
        'persist_turn_decision',
        'mark_commercial_check_pending',
        'update_commercial_check_result',
        'update_thread_control',
      ],
      n8nCommands: [
        'send_message',
        'run_precheck',
        'handoff',
        'keep_stage',
        'transition_stage',
      ],
      ragCapabilities: [
        'domain_router',
        'turn_semantic_interpreter',
        'continuity_interpreter',
        'signal_interpreter',
        'orchestration_envelope',
      ],
      operationalLimits: {
        llmMaxTokens: 9000,
        redisCacheRole: 'cache_only',
      },
    };
  }

  private projectCommercialChecks(rows: CommercialCheckRow[]) {
    const projected: Record<string, unknown> = {};
    for (const row of rows) {
      const result = row.result as Record<string, unknown> | null;
      const base: Record<string, unknown> = {
        commercialCheckId: row.commercialCheckId,
        subject: row.subject,
        precheckJobId: row.precheckJobId,
        status: row.status,
        stageActual: row.stageActual,
        nuevoStage: row.nuevoStage,
        operationMode: row.operationMode ?? 'legacy',
      };
      if (row.checkType === 'rut') {
        const commercialPrecheck = result?.['commercialPrecheck'] as
          Record<string, unknown> | undefined;
        projected.rut = {
          ...base,
          isEligible: commercialPrecheck?.['isEligible'] ?? null,
          creditLimit: commercialPrecheck?.['creditLimit'] ?? null,
        };
      } else if (row.checkType === 'lineas') {
        projected.lineas = {
          ...base,
          lines: Array.isArray(result?.['lines']) ? result?.['lines'] : [],
        };
      }
    }
    return projected;
  }

  private projectMemorySnapshot(row: ConversationMemorySnapshotRow | null) {
    return {
      revision: row ? Number(row.revision) : 0,
      activeGoal: row?.activeGoal ?? null,
      knownData: this.asRecord(row?.knownData) ?? {},
      openQuestions: Array.isArray(row?.openQuestions) ? row.openQuestions : [],
      resolvedQuestions: Array.isArray(row?.resolvedQuestions)
        ? row.resolvedQuestions
        : [],
      doNotAsk: Array.isArray(row?.doNotAsk) ? row.doNotAsk.map(String) : [],
      activeMenu: row?.activeMenu ?? null,
      pendingOperation: row?.pendingOperation ?? null,
      lastResolutionId: row?.lastResolutionId ?? null,
    };
  }

  private assertMemoryEvidence(operation: {
    operation: string;
    evidenceMessageIds?: string[];
    canonicalRef?: string;
  }): void {
    const hasMessageEvidence =
      Array.isArray(operation.evidenceMessageIds) &&
      operation.evidenceMessageIds.some((value) => String(value).trim());
    if (!hasMessageEvidence && !String(operation.canonicalRef || '').trim()) {
      throw new BadRequestException(
        `memory_evidence_required:${operation.operation}`,
      );
    }
  }

  private turnId(input: {
    sessionId: string;
    eventId: string;
    triggerType: string;
    causationId: string;
  }): string {
    return createHash('sha256')
      .update(
        [
          input.sessionId,
          input.eventId,
          input.triggerType,
          input.causationId,
        ].join(':'),
      )
      .digest('hex')
      .slice(0, 32);
  }

  private projectOperationalAlerts(
    commercialChecks: Record<string, unknown>,
  ): Array<Record<string, unknown>> {
    return Object.entries(commercialChecks).flatMap(([checkType, value]) => {
      const check = this.asRecord(value);
      if (!check || !['error', 'timeout'].includes(String(check['status']))) {
        return [];
      }
      return [
        {
          type: 'commercial_check_terminal_error',
          checkType,
          commercialCheckId: check['commercialCheckId'] ?? null,
          status: check['status'],
        },
      ];
    });
  }

  private latestCheck(
    checks: CommercialCheckRow[],
    checkType: 'rut' | 'lineas',
  ): CommercialCheckRow | undefined {
    return checks.find((check) => check.checkType === checkType);
  }

  private combineTextForExtraction(parts: Array<string | null | undefined>) {
    return parts
      .map((part) => String(part || '').trim())
      .filter(
        (part, index, allParts) => part && allParts.indexOf(part) === index,
      )
      .join('\n');
  }

  private extractRut(text: string): string | null {
    const matches = text.match(/\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK]\b/g) ?? [];
    for (const match of matches) {
      const compact = match.replace(/\./g, '').replace(/-/g, '').toUpperCase();
      const body = compact.slice(0, -1);
      const checkDigit = compact.slice(-1);
      if (this.isValidRut(body, checkDigit)) return `${body}-${checkDigit}`;
    }
    return null;
  }

  private isValidRut(body: string, checkDigit: string): boolean {
    if (!/^\d{7,8}$/.test(body)) return false;
    let multiplier = 2;
    let sum = 0;
    for (let index = body.length - 1; index >= 0; index -= 1) {
      sum += Number(body[index]) * multiplier;
      multiplier = multiplier === 7 ? 2 : multiplier + 1;
    }
    const expectedValue = 11 - (sum % 11);
    const expected =
      expectedValue === 11
        ? '0'
        : expectedValue === 10
          ? 'K'
          : String(expectedValue);
    return expected === checkDigit.toUpperCase();
  }

  private extractPhoneLines(text: string): string[] {
    const matches = text.match(/\b(?:\+?56)?9\d{8}\b/g) ?? [];
    return Array.from(
      new Set(
        matches.map((match) => match.replace(/^\+?56/, '').replace(/\D/g, '')),
      ),
    );
  }

  private asRecord(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return null;
    return value as Record<string, unknown>;
  }
}
