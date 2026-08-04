import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { MetaInboxService } from './meta-inbox.service';
import { N8nAuthGuard } from '../shared/guards';
import { ResolveThreadDto } from './dto/resolve-thread.dto';
import { N8nThreadControlDto } from './dto/n8n-thread-control.dto';
import { N8nContactUpsertDto } from './dto/n8n-contact-upsert.dto';
import { SendThreadMessageDto } from './dto/send-thread-message.dto';
import { N8nOfferEventCreateDto } from './dto/n8n-offer-event-create.dto';
import { N8nOfferEventUpdateDto } from './dto/n8n-offer-event-update.dto';
import { N8nOfferContextDto } from './dto/n8n-offer-context.dto';
import { N8nOfferEventQueryDto } from './dto/n8n-offer-event-query.dto';
import { N8nLeadAnalysisUpsertDto } from './dto/n8n-lead-analysis-upsert.dto';
import { N8nLeadAnalysisPatchDto } from './dto/n8n-lead-analysis-patch.dto';
import { ListMessagesQueryDto } from './dto/list-messages-query.dto';
import {
  N8nCommercialCheckCreateDto,
  N8nCommercialCheckUpdateDto,
} from './dto/n8n-commercial-check.dto';
import {
  N8nCommandResultsBatchDto,
  N8nExecutionStepResultsBatchDto,
  N8nStageTransitionDto,
  N8nRagTurnEnsureCommercialChecksDto,
  N8nRagTurnRequestQueryDto,
  N8nTurnContextEnsureDto,
  N8nTurnRunClaimDto,
  N8nTurnEffectResultV1Dto,
  N8nTurnResolutionPersistV1Dto,
  N8nRagTurnResponsePersistDto,
} from './dto/n8n-rag-turn.dto';

@ApiTags('Automatización N8N')
@Controller('meta-inbox/n8n')
@UseGuards(N8nAuthGuard)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class MetaInboxN8nController {
  constructor(private readonly metaInbox: MetaInboxService) {}

  @Get('stage-templates/:stageActual')
  @ApiOperation({
    summary: 'Obtener plantillas de etapa (n8n)',
    description:
      'Endpoint para n8n que devuelve las plantillas disponibles para una etapa.',
  })
  @ApiResponse({ status: 200, description: 'Plantillas de la etapa' })
  @ApiParam({
    name: 'stageActual',
    type: String,
    description: 'Nombre de la etapa actual',
  })
  getStageTemplatePaths(@Param('stageActual') stageActual: string) {
    return this.metaInbox.getStageTemplatePaths(stageActual);
  }

  @Post('resolve-thread')
  @ApiOperation({
    summary: 'Resolver hilo por actor',
    description:
      'Resuelve un hilo a partir de su actorExternalId y tipo de objeto.',
  })
  @ApiResponse({ status: 200, description: 'Hilo resuelto' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  resolveThread(@Body() body: ResolveThreadDto) {
    return this.metaInbox.resolveThreadByActor(
      body.actorExternalId,
      body.objectType,
      body.includeClosed === true,
    );
  }

  @Patch('thread-control')
  @ApiOperation({
    summary: 'Actualizar control de hilo (n8n)',
    description:
      'Endpoint para n8n que actualiza el modo de atención, etapa o asignación.',
  })
  @ApiResponse({ status: 200, description: 'Control actualizado' })
  updateThreadControl(@Body() body: N8nThreadControlDto) {
    return this.metaInbox.updateThreadControlForAutomation(body);
  }

  @Get('thread-assignment')
  @ApiOperation({
    summary: 'Obtener política de asignación (n8n)',
    description:
      'Devuelve la política operativa de asignación humana para que automatización adapte su comportamiento sin consultar la UI humana.',
  })
  @ApiResponse({
    status: 200,
    description: 'Configuración actual de asignación humana',
  })
  getThreadAssignmentSettingsSnapshot() {
    return this.metaInbox.getThreadAssignmentSettingsSnapshot();
  }

  @Patch('contact')
  @ApiOperation({
    summary: 'Actualizar contacto (n8n)',
    description: 'Endpoint para n8n que crea o actualiza un contacto.',
  })
  @ApiResponse({ status: 200, description: 'Contacto actualizado' })
  updateContact(@Body() body: N8nContactUpsertDto) {
    return this.metaInbox.updateContactForAutomation(body);
  }

  @Post('send-thread-message')
  @ApiOperation({
    summary: 'Enviar mensaje (n8n)',
    description: 'Endpoint para n8n que envía un mensaje a un hilo.',
  })
  @ApiResponse({ status: 201, description: 'Mensaje enviado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  sendThreadMessage(@Body() body: SendThreadMessageDto) {
    return this.metaInbox.sendThreadMessage({
      ...body,
      senderType: body.senderType || 'N8N',
      text: body.text?.trim(),
      caption: body.caption?.trim(),
      mediaUrl: body.mediaUrl?.trim(),
    });
  }

  @Post('offer-events')
  @ApiOperation({
    summary: 'Crear evento de oferta (n8n)',
    description: 'Crea un evento de oferta para seguimiento automatizado.',
  })
  @ApiResponse({ status: 201, description: 'Evento creado' })
  createOfferEvent(@Body() body: N8nOfferEventCreateDto) {
    return this.metaInbox.createOfferEventForAutomation(body);
  }

  @Patch('offer-events/:id')
  @ApiOperation({
    summary: 'Actualizar evento de oferta (n8n)',
    description: 'Actualiza un evento de oferta existente.',
  })
  @ApiResponse({ status: 200, description: 'Evento actualizado' })
  @ApiResponse({ status: 404, description: 'Evento no encontrado' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'UUID del evento de oferta',
  })
  updateOfferEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: N8nOfferEventUpdateDto,
  ) {
    return this.metaInbox.updateOfferEventForAutomation(id, body);
  }

  @Post('offer-events/context')
  @ApiOperation({
    summary: 'Obtener contexto de oferta',
    description: 'Obtiene el contexto completo de una oferta para una sesión.',
  })
  @ApiResponse({ status: 200, description: 'Contexto de oferta' })
  getOfferContext(@Body() body: N8nOfferContextDto) {
    return this.metaInbox.getOfferContextForAutomation(body);
  }

  @Get('offer-events/:id')
  @ApiOperation({
    summary: 'Obtener evento de oferta por ID',
    description: 'Devuelve un evento de oferta por su UUID.',
  })
  @ApiResponse({ status: 200, description: 'Evento de oferta' })
  @ApiResponse({ status: 404, description: 'Evento no encontrado' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'UUID del evento de oferta',
  })
  getOfferEvent(@Param('id', ParseUUIDPipe) id: string) {
    return this.metaInbox.getOfferEventById(id);
  }

  @Post('lead-analysis')
  @ApiOperation({
    summary: 'Crear/inicializar análisis de lead (n8n)',
    description:
      'Crea el registro de análisis de lead si no existe, o enriquece campos vacíos si ya existe. ' +
      'Nunca sobreescribe datos ingresados por humanos ni el resultado (GANADO/PERDIDO). ' +
      'Llamar al inicio de la delegación o cuando se dispone de datos del precheck-service.',
  })
  @ApiResponse({ status: 201, description: 'Análisis creado o enriquecido' })
  @ApiResponse({ status: 404, description: 'Sesión no encontrada' })
  upsertLeadAnalysis(@Body() body: N8nLeadAnalysisUpsertDto) {
    return this.metaInbox.upsertLeadAnalysisFromN8n(body);
  }

  @Patch('lead-analysis/:sessionId')
  @ApiOperation({
    summary: 'Actualizar análisis de lead (n8n)',
    description:
      'Actualización parcial del análisis de lead. Solo actualiza los campos explícitamente enviados. ' +
      'No permite modificar result, planContracted, saleType ni lossReason (campos de cierre humano). ' +
      'Usar conforme avanza la conversación para enriquecer datos inferenciales.',
  })
  @ApiResponse({ status: 200, description: 'Análisis actualizado' })
  @ApiResponse({ status: 404, description: 'Sesión o análisis no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID de la sesión' })
  patchLeadAnalysis(
    @Param('sessionId') sessionId: string,
    @Body() body: N8nLeadAnalysisPatchDto,
  ) {
    return this.metaInbox.patchLeadAnalysisFromN8n(sessionId, body);
  }

  @Get(':sessionId/messages')
  @ApiOperation({
    summary: 'Listar mensajes de un hilo (n8n)',
    description:
      'Devuelve los mensajes de una sesión para que RAG pueda usar el historial de conversación como contexto.',
  })
  @ApiResponse({ status: 200, description: 'Lista de mensajes' })
  @ApiResponse({ status: 404, description: 'Sesión no encontrada' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID de la sesión' })
  @ApiQuery({
    name: 'includeSystem',
    type: Boolean,
    required: false,
    description: 'Incluir mensajes del sistema',
  })
  listMessages(
    @Param('sessionId') sessionId: string,
    @Query() query: ListMessagesQueryDto,
  ) {
    return this.metaInbox.listMessages(sessionId, query.includeSystem);
  }

  @Post('turn-contexts/ensure')
  @ApiOperation({
    summary: 'Construir contexto conversacional neutral v1',
    description:
      'Deduplica datos duros detectables y devuelve la proyección canónica versionada con contextFingerprint.',
  })
  @ApiResponse({
    status: 201,
    description: 'ConversationContextV1 construido',
  })
  ensureTurnContext(@Body() body: N8nTurnContextEnsureDto) {
    return this.metaInbox.ensureTurnContext(body);
  }

  @Post('turn-runs/claim')
  @ApiOperation({
    summary: 'Reclamar ejecución exclusiva de un turno v1',
    description:
      'Adquiere o renueva un lease por sesión y persiste el run idempotente antes de resolver el turno.',
  })
  @ApiResponse({ status: 201, description: 'Resultado del claim' })
  @ApiResponse({ status: 409, description: 'Fingerprint incompatible' })
  claimTurnRun(@Body() body: N8nTurnRunClaimDto) {
    return this.metaInbox.claimTurnRun(body);
  }

  @Post('stage-transitions')
  @ApiOperation({
    summary: 'Aplicar transición de stage validada v1',
    description:
      'Valida lease, stage esperado y camino activo antes de aplicar la transición con compare-and-set.',
  })
  @ApiResponse({
    status: 201,
    description: 'Transición aplicada o idempotente',
  })
  @ApiResponse({ status: 409, description: 'Lease o stage obsoleto' })
  @ApiResponse({ status: 422, description: 'Camino no permitido' })
  transitionStage(@Body() body: N8nStageTransitionDto) {
    return this.metaInbox.transitionStage(body);
  }

  @Put('turn-runs/:turnId/resolution')
  @ApiOperation({
    summary: 'Persistir resolución neutral v1',
    description:
      'Vincula una resolución al fingerprint reclamado y aplica su patch de memoria en la misma transacción.',
  })
  @ApiResponse({
    status: 200,
    description: 'Resolución aplicada o idempotente',
  })
  @ApiResponse({
    status: 409,
    description: 'Lease, contexto o resolución en conflicto',
  })
  persistTurnResolution(
    @Param('turnId') turnId: string,
    @Body() body: N8nTurnResolutionPersistV1Dto,
  ) {
    return this.metaInbox.persistTurnResolution(turnId, body);
  }

  @Put('turn-runs/:turnId/effects/:effectId')
  @ApiOperation({
    summary: 'Persistir resultado idempotente de efecto v1',
    description:
      'Registra un efecto de la resolución y, cuando corresponde, actualiza el run y libera su lease atómicamente.',
  })
  @ApiResponse({ status: 200, description: 'Efecto aplicado o idempotente' })
  @ApiResponse({
    status: 409,
    description: 'Lease, estado o resultado en conflicto',
  })
  persistEffectResult(
    @Param('turnId') turnId: string,
    @Param('effectId') effectId: string,
    @Body() body: N8nTurnEffectResultV1Dto,
  ) {
    return this.metaInbox.persistEffectResult(turnId, effectId, body);
  }

  @Post('rag-turn-request')
  @ApiOperation({
    summary: 'Construir ragTurnRequest',
    description:
      'Construye el contrato de turno conversacional que n8n debe transportar a RAG sin reconstruir contexto.',
  })
  @ApiResponse({ status: 201, description: 'ragTurnRequest construido' })
  buildRagTurnRequest(@Body() body: N8nRagTurnRequestQueryDto) {
    return this.metaInbox.buildRagTurnRequest(body);
  }

  @Post('rag-turn-request/ensure-commercial-checks')
  @ApiOperation({
    summary:
      'Asegurar checks comerciales detectables y reconstruir ragTurnRequest',
    description:
      'Detecta datos duros conservadores del turno actual, crea commercial_checks idempotentes cuando corresponde y devuelve un ragTurnRequest rehidratado.',
  })
  @ApiResponse({ status: 201, description: 'ragTurnRequest rehidratado' })
  ensureCommercialChecksAndBuildRagTurnRequest(
    @Body() body: N8nRagTurnEnsureCommercialChecksDto,
  ) {
    return this.metaInbox.ensureCommercialChecksAndBuildRagTurnRequest(body);
  }

  @Post('rag-turn-response')
  @ApiOperation({
    summary: 'Persistir respuesta de RAG',
    description:
      'Persiste interpretación, contextDelta, policyDecision, envelope y validación devueltos por RAG.',
  })
  @ApiResponse({ status: 201, description: 'Respuesta persistida' })
  persistRagTurnResponse(@Body() body: N8nRagTurnResponsePersistDto) {
    return this.metaInbox.persistRagTurnResponseForAutomation(body);
  }

  @Post('command-results')
  @ApiOperation({
    summary: 'Persistir resultados de comandos del envelope',
    description:
      'Registra ejecución, omisión o fallo de comandos ejecutados por n8n para un orchestrationEnvelope.',
  })
  @ApiResponse({ status: 201, description: 'Resultados registrados' })
  persistCommandResults(@Body() body: N8nCommandResultsBatchDto) {
    return this.metaInbox.persistCommandResultsForAutomation(body.results);
  }

  @Post('execution-step-results')
  @ApiOperation({
    summary: 'Persistir resultados de steps del executionPlan',
    description:
      'Registra ejecución, omisión o fallo usando stepId/sourceCommandType del executionPlan devuelto por RAG.',
  })
  @ApiResponse({ status: 201, description: 'Resultados de steps registrados' })
  persistExecutionStepResults(@Body() body: N8nExecutionStepResultsBatchDto) {
    return this.metaInbox.persistExecutionStepResultsForAutomation(
      body.results,
    );
  }

  @Post('commercial-checks')
  @ApiOperation({
    summary: 'Crear commercial check',
    description:
      'Crea el hecho canónico de evaluación comercial cuando el cliente ya entregó RUT o líneas.',
  })
  @ApiResponse({ status: 201, description: 'Commercial check creado' })
  createCommercialCheck(@Body() body: N8nCommercialCheckCreateDto) {
    return this.metaInbox.createCommercialCheckForAutomation(body);
  }

  @Patch('commercial-checks/:commercialCheckId')
  @ApiOperation({
    summary: 'Actualizar commercial check',
    description:
      'Actualiza por commercialCheckId el jobId, estado técnico, resultado sanitizado o nuevoStage observado por n8n.',
  })
  @ApiResponse({ status: 200, description: 'Commercial check actualizado' })
  @ApiParam({
    name: 'commercialCheckId',
    type: String,
    description: 'UUID canónico del commercial check',
  })
  updateCommercialCheck(
    @Param('commercialCheckId', ParseUUIDPipe) commercialCheckId: string,
    @Body() body: N8nCommercialCheckUpdateDto,
  ) {
    return this.metaInbox.updateCommercialCheckForAutomation(
      commercialCheckId,
      body,
    );
  }

  @Get('offer-events')
  @ApiOperation({
    summary: 'Listar eventos de oferta',
    description: 'Lista eventos de oferta con filtros por sesión y fechas.',
  })
  @ApiResponse({ status: 200, description: 'Lista de eventos de oferta' })
  @ApiQuery({
    name: 'sessionId',
    type: String,
    required: true,
    description: 'ID de la sesión',
  })
  @ApiQuery({
    name: 'desde',
    type: String,
    required: false,
    description: 'Fecha inicio (ISO)',
  })
  @ApiQuery({
    name: 'hasta',
    type: String,
    required: false,
    description: 'Fecha fin (ISO)',
  })
  listOfferEvents(@Query() query: N8nOfferEventQueryDto) {
    return this.metaInbox.listOfferEvents(query);
  }
}
