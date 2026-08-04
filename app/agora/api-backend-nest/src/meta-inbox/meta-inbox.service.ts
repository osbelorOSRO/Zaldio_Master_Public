import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { IMetaInboxGateway } from './interfaces/meta-inbox-gateway.interface';
import type { PrismaService } from '../database/prisma/prisma.service';
import {
  IThreadGateway,
  THREAD_GATEWAY,
  ThreadActorUser,
  ThreadSelectorInput,
} from './interfaces/thread-gateway.interface';
import { UsuarioJWT } from '../auth/interfaces/usuario.interface';
import { ContactService } from './services/contact.service';
import { MessageSendService } from './services/message-send.service';
import { OfferContextService } from './services/offer-context.service';
import { WhatsappIdentityService } from './services/whatsapp-identity.service';
import {
  ThreadEventService,
  ThreadEventInput,
} from './services/thread-event.service';
import { LeadSalesAnalysisService } from './services/lead-sales-analysis.service';
import { ConversationalTurnService } from './services/conversational-turn.service';
import { UpsertSalesAnalysisDto } from './dto/upsert-sales-analysis.dto';
import { N8nLeadAnalysisUpsertDto } from './dto/n8n-lead-analysis-upsert.dto';
import { N8nLeadAnalysisPatchDto } from './dto/n8n-lead-analysis-patch.dto';
import {
  N8nCommercialCheckCreateDto,
  N8nCommercialCheckUpdateDto,
} from './dto/n8n-commercial-check.dto';
import {
  N8nCommandResultDto,
  N8nExecutionStepResultDto,
  N8nStageTransitionDto,
  N8nRagTurnEnsureCommercialChecksDto,
  N8nTurnContextEnsureDto,
  N8nTurnRunClaimDto,
  N8nTurnEffectResultV1Dto,
  N8nTurnResolutionPersistV1Dto,
  N8nRagTurnResponsePersistDto,
} from './dto/n8n-rag-turn.dto';
import { LeadCatalogRepository } from './repositories/lead-catalog.repository';
import {
  CreateCatalogOptionDto,
  UpdateCatalogOptionDto,
} from './dto/catalog-option.dto';

@Injectable()
export class MetaInboxService implements IMetaInboxGateway {
  constructor(
    @Inject(THREAD_GATEWAY) private readonly threadService: IThreadGateway,
    private readonly contactService: ContactService,
    private readonly messageSend: MessageSendService,
    private readonly offerContext: OfferContextService,
    private readonly whatsappIdentity: WhatsappIdentityService,
    private readonly threadEvent: ThreadEventService,
    private readonly salesAnalysis: LeadSalesAnalysisService,
    private readonly leadCatalog: LeadCatalogRepository,
    private readonly conversationalTurn: ConversationalTurnService,
  ) {}

  // --- Thread Event ---

  recordThreadEvent(
    input: ThreadEventInput,
    client?: PrismaService | Prisma.TransactionClient,
  ): Promise<void> {
    return this.threadEvent.recordThreadEvent(input, client);
  }

  listMessages(sessionId: string, includeSystem = false) {
    return this.threadEvent.listMessages(sessionId, includeSystem);
  }

  buildRagTurnRequest(input: {
    sessionId: string;
    currentMessageId?: string;
    includeSystem?: boolean;
    messageTextOverrides?: Record<string, string>;
    turnInputOverride?: {
      currentMessageId: string;
      rawText: string | null;
      normalizedText: string;
      mediaText: string | null;
      inputCompleteness:
        | 'text_available'
        | 'media_text_available'
        | 'text_and_media_text_available';
      normalizationErrors: string[];
    };
  }) {
    return this.conversationalTurn.buildRagTurnRequest(input);
  }

  ensureCommercialChecksAndBuildRagTurnRequest(
    input: N8nRagTurnEnsureCommercialChecksDto,
  ) {
    return this.conversationalTurn.ensureCommercialChecksAndBuildRagTurnRequest(
      input,
    );
  }

  ensureTurnContext(input: N8nTurnContextEnsureDto) {
    return this.conversationalTurn.ensureTurnContext(input);
  }

  claimTurnRun(input: N8nTurnRunClaimDto) {
    return this.conversationalTurn.claimTurnRun(input);
  }

  transitionStage(input: N8nStageTransitionDto) {
    return this.conversationalTurn.transitionStage(input);
  }

  persistTurnResolution(turnId: string, input: N8nTurnResolutionPersistV1Dto) {
    return this.conversationalTurn.persistTurnResolution(turnId, input);
  }

  persistEffectResult(
    turnId: string,
    effectId: string,
    input: N8nTurnEffectResultV1Dto,
  ) {
    return this.conversationalTurn.persistEffectResult(turnId, effectId, input);
  }

  createCommercialCheckForAutomation(input: N8nCommercialCheckCreateDto) {
    return this.conversationalTurn.createCommercialCheck(input);
  }

  updateCommercialCheckForAutomation(
    commercialCheckId: string,
    input: N8nCommercialCheckUpdateDto,
  ) {
    return this.conversationalTurn.updateCommercialCheck(
      commercialCheckId,
      input,
    );
  }

  getLatestCommercialChecksForSession(sessionId: string) {
    return this.conversationalTurn.getLatestCommercialChecks(sessionId);
  }

  persistRagTurnResponseForAutomation(input: N8nRagTurnResponsePersistDto) {
    return this.conversationalTurn.persistRagTurnResponse(input);
  }

  persistCommandResultsForAutomation(results: N8nCommandResultDto[]) {
    return this.conversationalTurn.persistCommandResults(results);
  }

  persistExecutionStepResultsForAutomation(
    results: N8nExecutionStepResultDto[],
  ) {
    return this.conversationalTurn.persistExecutionStepResults(results);
  }

  // --- Threads ---

  listThreads(input: {
    limit?: number;
    offset?: number;
    includeClosed?: boolean;
    statusView?: string;
    objectType?: string;
    attentionMode?: string;
    assignmentView?: string;
    user?: ThreadActorUser;
  }) {
    return this.threadService.listThreads(input);
  }

  ensureWhatsappThreadForContact(actorExternalId: string) {
    return this.threadService.ensureWhatsappThreadForContact(actorExternalId);
  }

  getStageTemplatePaths(stageActual: string) {
    return this.threadService.getStageTemplatePaths(stageActual);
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
  ) {
    if (input.threadStatus === 'CLOSED') {
      await this.assertLeadResultDefined(sessionId);
    }
    return this.threadService.updateThreadControl(
      sessionId,
      input,
      eventSource,
    );
  }

  reopenThread(sessionId: string) {
    return this.threadService.reopenThread(sessionId);
  }

  claimThread(sessionId: string, user: ThreadActorUser) {
    return this.threadService.claimThread(sessionId, user);
  }

  releaseThread(sessionId: string, user: ThreadActorUser) {
    return this.threadService.releaseThread(sessionId, user);
  }

  assignThread(
    sessionId: string,
    assigneeUserId: number,
    user: ThreadActorUser,
  ) {
    return this.threadService.assignThread(sessionId, assigneeUserId, user);
  }

  listAssignmentCandidates(sessionId: string, user: ThreadActorUser) {
    return this.threadService.listAssignmentCandidates(sessionId, user);
  }

  getQueueSupervisionSnapshot() {
    return this.threadService.getQueueSupervisionSnapshot();
  }

  async getThreadAssignmentSettingsSnapshot() {
    const settings =
      await this.threadService.getThreadAssignmentSettingsSnapshot();
    return {
      id: settings.id,
      mode: settings.mode,
      assignment_scope: settings.assignmentScope,
      allow_reassignment: settings.allowReassignment,
      auto_assign_on_human: settings.autoAssignOnHuman,
      sticky_assignment: settings.stickyAssignment,
      timezone: settings.timezone,
      max_open_threads_per_user: settings.maxOpenThreadsPerUser,
      updated_at: settings.updatedAt,
      schedule: settings.schedule.map((entry) => ({
        weekday: entry.weekday,
        start_time: entry.startTime,
        end_time: entry.endTime,
        is_enabled: entry.isEnabled,
      })),
    };
  }

  resolveThreadByActor(
    actorExternalId: string,
    objectType: string,
    includeClosed = false,
  ) {
    return this.threadService.resolveThreadByActor(
      actorExternalId,
      objectType,
      includeClosed,
    );
  }

  async updateThreadControlForAutomation(
    input: ThreadSelectorInput & {
      threadStatus?: string;
      attentionMode?: string;
      threadStage?: string;
      stageControl?: Record<string, unknown>;
    },
  ) {
    if (input.threadStatus === 'CLOSED') {
      const sessionId =
        input.sessionId ??
        (await this.threadService
          .resolveSessionIdForAutomation(input)
          .catch(() => null));
      if (sessionId) await this.assertLeadResultDefined(sessionId);
    }
    return this.threadService.updateThreadControlForAutomation(input);
  }

  // --- Contacts ---

  listContacts(input: {
    search?: string;
    objectType?: string;
    limit?: number;
    offset?: number;
  }) {
    return this.contactService.listContacts(input);
  }

  createWhatsappContact(input: {
    phone: string;
    displayName?: string;
    firstName?: string;
    lastName?: string;
    rut?: string;
    address?: string;
    email?: string;
    notes?: string;
    city?: string;
    region?: string;
  }) {
    return this.contactService.createWhatsappContact(input);
  }

  updateContact(
    sessionId: string,
    input: {
      displayName?: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
      rut?: string;
      address?: string;
      email?: string;
      notes?: string;
      city?: string;
      region?: string;
    },
  ) {
    return this.contactService.updateContact(sessionId, input);
  }

  updateContactForAutomation(
    input: ThreadSelectorInput & {
      displayName?: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
      rut?: string;
      address?: string;
      email?: string;
      notes?: string;
      city?: string;
      region?: string;
    },
  ) {
    return this.contactService.updateContactForAutomation(input);
  }

  // --- WhatsApp Identity ---

  resolveWhatsappIdentity(input: {
    sessionId?: string;
    actorExternalId?: string;
    phone?: string;
  }) {
    return this.whatsappIdentity.resolveWhatsappIdentity(input);
  }

  listWhatsappAdLeadStats(input: { sourceId?: string; limit?: number }) {
    return this.whatsappIdentity.listWhatsappAdLeadStats(input);
  }

  listFcaMarketplaceLeadStats(input: { sourceId?: string; limit?: number }) {
    return this.whatsappIdentity.listFcaMarketplaceLeadStats(input);
  }

  updateWhatsappBlockStatus(input: {
    action: 'block' | 'unblock';
    sessionId?: string;
    actorExternalId?: string;
    phone?: string;
  }) {
    return this.whatsappIdentity.updateBlockStatus(input);
  }

  // --- Offer Context ---

  createOfferEventForAutomation(input: {
    sessionId: string;
    stageActual: string;
    tipo: string;
    codigo: string;
    decision?: string;
    idempotencyKey?: string;
  }) {
    return this.offerContext.createOfferEventForAutomation(input);
  }

  getOfferEventById(id: string) {
    return this.offerContext.getOfferEventById(id);
  }

  updateOfferEventForAutomation(
    id: string,
    input: {
      sessionId?: string;
      stageActual?: string;
      tipo?: string;
      codigo?: string;
      decision?: string;
      idempotencyKey?: string;
    },
  ) {
    return this.offerContext.updateOfferEventForAutomation(id, input);
  }

  listOfferEvents(input: {
    sessionId?: string;
    codigo?: string;
    decision?: string;
    stageActual?: string;
    tipo?: string;
  }) {
    return this.offerContext.listOfferEvents(input);
  }

  getOfferContextForAutomation(input: {
    sessionId: string;
    stageActual?: string;
    modo?: string;
    decision?: string;
    currentOfferId?: string;
    currentCodigo?: string;
    lineas?: number;
  }) {
    return this.offerContext.getOfferContextForAutomation(input);
  }

  // --- Message Send ---

  sendText(
    sessionId: string,
    text: string,
    callerUser?: UsuarioJWT,
    idempotencyKey?: string,
  ) {
    return this.messageSend.sendText(
      sessionId,
      text,
      callerUser,
      idempotencyKey,
    );
  }

  sendMedia(
    sessionId: string,
    file: Express.Multer.File,
    caption?: string,
    callerUser?: UsuarioJWT,
    idempotencyKey?: string,
  ) {
    return this.messageSend.sendMedia(
      sessionId,
      file,
      caption,
      callerUser,
      idempotencyKey,
    );
  }

  sendSticker(
    sessionId: string,
    stickerUrl: string,
    callerUser?: UsuarioJWT,
    idempotencyKey?: string,
  ) {
    return this.messageSend.sendSticker(
      sessionId,
      stickerUrl,
      callerUser,
      idempotencyKey,
    );
  }

  sendSystemText(input: ThreadSelectorInput & { text: string }) {
    return this.messageSend.sendSystemText(input);
  }

  sendThreadMessage(
    input: ThreadSelectorInput & {
      senderType?: 'HUMAN' | 'N8N' | 'SYSTEM';
      text?: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'audio' | 'document' | 'video' | 'sticker';
      caption?: string;
      fileName?: string;
      mimeType?: string;
      idempotencyKey?: string;
    },
    callerUser?: UsuarioJWT,
  ) {
    return this.messageSend.sendThreadMessage(input, callerUser);
  }

  // --- Sales Analysis ---

  async upsertSalesAnalysis(sessionId: string, dto: UpsertSalesAnalysisDto) {
    await this.salesAnalysis.assertSessionExists(sessionId);
    return this.salesAnalysis.upsert(sessionId, dto);
  }

  getSalesAnalysis(sessionId: string) {
    return this.salesAnalysis.findBySession(sessionId);
  }

  async upsertLeadAnalysisFromN8n(dto: N8nLeadAnalysisUpsertDto) {
    await this.salesAnalysis.assertSessionExists(dto.sessionId);
    return this.salesAnalysis.upsertFromN8n(dto.sessionId, dto);
  }

  async patchLeadAnalysisFromN8n(
    sessionId: string,
    dto: N8nLeadAnalysisPatchDto,
  ) {
    await this.salesAnalysis.assertSessionExists(sessionId);
    return this.salesAnalysis.patchFromN8n(sessionId, dto);
  }

  /**
   * PATCH del análisis de lead para SIMPLIFICA (diseño técnico v3, 16.12).
   *
   * Ruta result-capable: SIMPLIFICA SÍ puede fijar `result` (GANADO/PERDIDO),
   * a diferencia de `patchLeadAnalysisFromN8n`, que lo tiene prohibido. La firma
   * es estructural (no importa el DTO de SIMPLIFICA) para no acoplar meta-inbox
   * al módulo simplifica.
   */
  async patchLeadAnalysisForSimplifica(
    sessionId: string,
    dto: {
      leadType?: string;
      ageRange?: string;
      sex?: string;
      customerType?: string;
      purchaseIntent?: string;
      verbalizationTags?: string[];
      verbalizationText?: string;
      result?: string;
    },
  ) {
    await this.salesAnalysis.assertSessionExists(sessionId);
    return this.salesAnalysis.patchForSimplifica(sessionId, dto);
  }

  private async assertLeadResultDefined(sessionId: string): Promise<void> {
    const result = await this.salesAnalysis.findResultBySession(sessionId);
    if (!result || result === 'EN_PROCESO') {
      throw new UnprocessableEntityException('lead_result_required');
    }
  }

  // --- Lead Catalog ---

  listLeadCatalog() {
    return this.leadCatalog.listAllRaw();
  }

  createLeadCatalogOption(dto: CreateCatalogOptionDto) {
    return this.leadCatalog.create(dto);
  }

  updateLeadCatalogOption(id: string, dto: UpdateCatalogOptionDto) {
    return this.leadCatalog.update(id, dto);
  }
}
