import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { SimplificaAdminGuard, SimplificaAuthGuard } from '../shared/guards';
import { SimplificaExceptionFilter } from './errors/simplifica-exception.filter';
import { SimplificaBootstrapRequestDto } from './dto/bootstrap.dto';
import { SimplificaBootstrapService } from './services/bootstrap.service';
import { SimplificaDecisionCommitDto } from './dto/decision-commit.dto';
import { SimplificaDecisionCommitService } from './services/decision-commit.service';
import { SimplificaSlotUpsertDto } from './dto/slot.dto';
import { SimplificaSlotsService } from './services/slots.service';
import { SimplificaHandoffRequestDto } from './dto/handoff.dto';
import { SimplificaHandoffService } from './services/handoff.service';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { SendThreadMessageDto } from '../meta-inbox/dto/send-thread-message.dto';
import { N8nOfferContextDto } from '../meta-inbox/dto/n8n-offer-context.dto';
import { N8nOfferEventCreateDto } from '../meta-inbox/dto/n8n-offer-event-create.dto';
import { N8nOfferEventUpdateDto } from '../meta-inbox/dto/n8n-offer-event-update.dto';
import { N8nLeadAnalysisUpsertDto } from '../meta-inbox/dto/n8n-lead-analysis-upsert.dto';
import { SimplificaLeadAnalysisPatchDto } from './dto/lead-analysis.dto';
import { SimplificaConfigRuntimeQueryDto } from './dto/config-runtime.dto';
import { SimplificaConfigRuntimeService } from './services/config-runtime.service';
import { SimplificaArtifactLifecycleDto } from './dto/artifact-lifecycle.dto';
import { SimplificaCheckpointMigrateDto } from './dto/checkpoint-migrate.dto';
import { SimplificaLifecycleService } from './services/lifecycle.service';
import { SimplificaCheckpointMigrationService } from './services/checkpoint-migration.service';
import { SimplificaDomainException } from './errors/simplifica-domain.exception';
import { isSimplificaArtifactType } from './constants/artifact.constants';
import { SimplificaOutboxService } from './services/outbox.service';
import {
  SimplificaOutboxClaimDto,
  SimplificaOutboxCompleteDto,
} from './dto/outbox.dto';

/**
 * Rutas nuevas de SIMPLIFICA bajo `/simplifica/v1/*` (diseño técnico v3,
 * sección 16). El `SimplificaController` existente (`/simplifica/commercial-checks`,
 * sin `/v1/`) se deja intacto — el prefijo en las rutas ya existentes es
 * trabajo de otra etapa, no de este sprint.
 */
@ApiTags('SIMPLIFICA v1')
@Controller('simplifica/v1')
@UseGuards(SimplificaAuthGuard)
@UseFilters(SimplificaExceptionFilter)
export class SimplificaV1Controller {
  constructor(
    private readonly bootstrap: SimplificaBootstrapService,
    private readonly decisionCommit: SimplificaDecisionCommitService,
    private readonly slots: SimplificaSlotsService,
    private readonly handoffs: SimplificaHandoffService,
    private readonly metaInbox: MetaInboxService,
    private readonly configRuntime: SimplificaConfigRuntimeService,
    private readonly lifecycle: SimplificaLifecycleService,
    private readonly checkpointMigration: SimplificaCheckpointMigrationService,
    private readonly outbox: SimplificaOutboxService,
  ) {}

  @Post('bootstrap')
  @ApiOperation({
    summary: 'Bootstrap del hilo',
    description:
      'Localiza el hilo, crea el checkpoint si no existe (upsert idempotente por sessionId) y fija las versiones de configuración del hilo. Sección 16.1.',
  })
  @ApiResponse({
    status: 200,
    description: 'Checkpoint, hechos y versiones del hilo',
  })
  bootstrapThread(@Body() body: SimplificaBootstrapRequestDto) {
    return this.bootstrap.bootstrap({
      sessionId: body.sessionId,
      actorId: body.actorId,
    });
  }

  @Post('decisions/commit')
  @ApiOperation({
    summary: 'Commit atómico de decisión',
    description:
      'Transacción única: verifica expectedRevision, inserta el decision record, actualiza checkpoint + revisión, proyecta el estado a threads e inserta las acciones en outbox. Sección 16.2.1.',
  })
  @ApiResponse({ status: 200, description: 'Nueva revisión del checkpoint' })
  @ApiResponse({
    status: 409,
    description: 'REVISION_CONFLICT / CHECKPOINT_TERMINAL',
  })
  commitDecision(@Body() body: SimplificaDecisionCommitDto) {
    return this.decisionCommit.commit(body);
  }

  @Post('outbox/claim')
  @ApiOperation({ summary: 'Reclamar acciones durables para el worker Go' })
  claimOutbox(@Body() body: SimplificaOutboxClaimDto) {
    return this.outbox.claim(body.limit, body.staleInFlightSeconds);
  }

  @Post('outbox/complete')
  @ApiOperation({
    summary: 'Confirmar entrega, reintento o dead-letter de una acción',
  })
  completeOutbox(@Body() body: SimplificaOutboxCompleteDto) {
    return this.outbox!.complete(
      body.actionId,
      body.status,
      body.nextAttemptAt,
    );
  }

  @Post('slots')
  @ApiOperation({
    summary: 'Persistencia o corrección de un slot',
    description:
      'RUT, líneas, cantidad de líneas, trámite u oferta seleccionada. CAP no es un slot de SIMPLIFICA. Sección 16.3.',
  })
  @ApiResponse({
    status: 200,
    description: 'accepted + invalidatedEvaluations',
  })
  upsertSlot(@Body() body: SimplificaSlotUpsertDto) {
    return this.slots.persistOrCorrect({
      sessionId: body.sessionId,
      slotType: body.slotType,
      value: body.value,
    });
  }

  @Post('handoffs')
  @ApiOperation({
    summary: 'Handoff: registrar traza y cerrar checkpoint',
    description:
      'Un solo destino para todos los motivos (N-P06), incluido ' +
      'INELIGIBLE_QUANTITY (TASK-045, línea nueva). No hay tabla de handoffs: ' +
      'un handoff activo ES la proyección ya aplicada en threads. La transición ' +
      'a HUMAN la hace el commit de decisión con ThreadProjectionMapper; este ' +
      'endpoint solo valida esa proyección, registra idempotencia y cierra el ' +
      'checkpoint como terminal handed_off. `summary` es determinista, lo arma ' +
      'el Orquestador y solo se recibe aquí. Idempotente por idempotencyKey: ' +
      'reintentar con la misma clave devuelve el mismo handoffId sin duplicar ' +
      'la traza. Sección 16.5.',
  })
  @ApiResponse({ status: 201, description: 'handoffId + status=created' })
  @ApiResponse({
    status: 409,
    description:
      'HANDOFF_PROJECTION_MISSING (el commit no proyectó HUMAN/thread_stage)',
  })
  createHandoff(@Body() body: SimplificaHandoffRequestDto) {
    return this.handoffs.createHandoff(body);
  }

  @Post('send-thread-message')
  @ApiOperation({
    summary: 'Enviar mensaje al hilo (SIMPLIFICA)',
    description:
      'Reutiliza MetaInboxService.sendThreadMessage (misma ruta de envío que ' +
      'automatización N8N): entrega el mensaje al canal y devuelve la confirmación ' +
      'de ENTREGA (dispatch/externalEventId), nunca la confirmación de lectura del ' +
      'cliente. Idempotente por idempotencyKey: repetir la misma clave no reenvía ' +
      'externamente, devuelve el resultado del intento ya registrado. El único cambio ' +
      'respecto a la ruta N8N es el prefijo /v1/ y el guard de SIMPLIFICA (a nivel de ' +
      'clase). Sección 16.6.',
  })
  @ApiResponse({
    status: 201,
    description: 'Mensaje entregado (confirmación de entrega)',
  })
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

  @Post('offer-events/context')
  @ApiOperation({
    summary: 'Contexto de oferta para el Resolutor',
    description:
      'Reutiliza OfferContextService (vía MetaInboxService) para devolver el contexto de oferta ' +
      'y los candidatos de contraoferta (cheaper, sameLevelDifferentLines, higherLevel, ' +
      'matchingRequestedLines) ya filtrados por modo, más la lista textual de constraints. ' +
      'Las constraints son contexto de prompt para el Resolutor, no reglas evaluadas por el ' +
      'motor. Solo lectura. Sección 16.9.',
  })
  @ApiResponse({ status: 200, description: 'Contexto de oferta + candidatos' })
  getOfferContext(@Body() body: N8nOfferContextDto) {
    return this.metaInbox.getOfferContextForAutomation(body);
  }

  @Get('offer-events/:id')
  @ApiOperation({
    summary: 'Obtener evento de oferta por ID',
    description:
      'Reutiliza OfferContextService (vía MetaInboxService) para devolver un evento de oferta ' +
      'por su UUID. Una oferta inexistente/no aplicable es rechazada. Solo lectura. Sección 16.9.',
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

  @Post('offer-events')
  @ApiOperation({
    summary: 'Registrar la oferta presentada (evento de oferta)',
    description:
      'Reutiliza OfferContextService (vía MetaInboxService) para crear el evento que audita la ' +
      'oferta presentada al cliente, vinculado al hilo (sessionId) y a la revisión del checkpoint. ' +
      'La decisión nace en `indefinido` por defecto; la aceptación/rechazo se registra después con ' +
      'PATCH sobre el mismo evento. No crea un evento distinto por cada decisión: la decisión es un ' +
      'campo mutable del mismo evento, por lo que reaplicar la misma acción no lo registra dos veces. ' +
      'Sección 16.9.',
  })
  @ApiResponse({ status: 201, description: 'Evento de oferta creado' })
  createOfferEvent(@Body() body: N8nOfferEventCreateDto) {
    return this.metaInbox.createOfferEventForAutomation(body);
  }

  @Patch('offer-events/:id')
  @ApiOperation({
    summary: 'Actualizar la decisión de un evento de oferta',
    description:
      'Reutiliza OfferContextService (vía MetaInboxService) para actualizar en sitio la decisión del ' +
      'evento (acepta/objeta/rechaza/indefinido) identificado por su UUID. La actualización es ' +
      'idempotente por acción: aplicar la misma decisión sobre el mismo evento no genera un evento ' +
      'nuevo ni registra la decisión dos veces. Sección 16.9.',
  })
  @ApiResponse({ status: 200, description: 'Evento de oferta actualizado' })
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

  @Post('lead-analysis')
  @ApiOperation({
    summary: 'Crear/inicializar análisis de lead (SIMPLIFICA)',
    description:
      'Crea el registro de análisis de lead vinculado al hilo (sessionId → thread) ' +
      'si no existe, o completa campos en blanco si ya existe — nunca sobreescribe un ' +
      'campo ya seteado ni el resultado. Mismo patrón create-or-fill que la ruta N8N ' +
      '(reutiliza MetaInboxService.upsertLeadAnalysisFromN8n): fijar el resultado ' +
      '(GANADO/PERDIDO) es exclusivo del PATCH de SIMPLIFICA, no de esta ruta. ' +
      'Sección 16.12.',
  })
  @ApiResponse({ status: 201, description: 'Análisis creado o completado' })
  @ApiResponse({ status: 404, description: 'Hilo (sesión) no encontrado' })
  upsertLeadAnalysis(@Body() body: N8nLeadAnalysisUpsertDto) {
    return this.metaInbox.upsertLeadAnalysisFromN8n(body);
  }

  @Patch('lead-analysis/:sessionId')
  @ApiOperation({
    summary: 'Actualizar análisis de lead + fijar resultado (SIMPLIFICA)',
    description:
      'Actualización parcial del análisis de lead vinculado al hilo (sessionId). Solo ' +
      'modifica los campos enviados. A diferencia de la ruta N8N, SIMPLIFICA SÍ puede ' +
      'fijar `result` (GANADO/PERDIDO) — capacidad N-P07 bloque 4 que N8N nunca tuvo. ' +
      'Fijar el resultado es lo que habilita la transición OPEN→CLOSED del hilo ' +
      '(close-guard del dominio, que no se duplica ni se debilita aquí). La ' +
      'clasificación de `sex` y el lookup de `age_range` se resuelven en el handler ' +
      'CREATE_HANDOFF (lado SIMPLIFICA), no en este endpoint. Sección 16.12.',
  })
  @ApiResponse({ status: 200, description: 'Análisis actualizado' })
  @ApiResponse({
    status: 404,
    description: 'Hilo o análisis de lead no encontrado',
  })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID de la sesión' })
  patchLeadAnalysis(
    @Param('sessionId') sessionId: string,
    @Body() body: SimplificaLeadAnalysisPatchDto,
  ) {
    return this.metaInbox.patchLeadAnalysisForSimplifica(sessionId, body);
  }

  @Get('config/runtime')
  @ApiOperation({
    summary: 'Configuración versionada de runtime',
    description:
      'Devuelve el catálogo de textos real (filas de simplifica_text_catalog) ' +
      'de la versión que corresponde, ya no un placeholder. La versión se ' +
      'resuelve por prioridad: textCatalogVersion explícito > versión fijada ' +
      'por el checkpoint del hilo (sessionId) > versión actual para nuevos ' +
      'bootstraps. Pasar sessionId garantiza que una publicación nueva no ' +
      'afecte a un hilo con checkpoint ya creado (sección 11.1). Solo lectura, ' +
      'sin efecto de escritura. Los campos offerCatalogSnapshot / ' +
      'eligibilityTree* / flowDefinitions del contrato 16.7 se exponen null ' +
      'hasta su propia tarea. Sección 16.7.',
  })
  @ApiResponse({
    status: 200,
    description: 'textCatalogVersion + textCatalog (filas reales)',
  })
  @ApiResponse({
    status: 404,
    description: 'NOT_FOUND (sessionId sin checkpoint)',
  })
  getRuntimeConfig(@Query() query: SimplificaConfigRuntimeQueryDto) {
    return this.configRuntime.getRuntimeConfig(query);
  }

  @Post('config/:artifactType/publish')
  @UseGuards(SimplificaAdminGuard)
  @ApiOperation({
    summary: 'Publicar una versión de un artefacto administrado',
    description:
      'Transiciona TODAS las filas de una versión del catálogo (texto, ' +
      'flujo o prompt) de approved a published (sección 11.1/11.2.3). Solo ' +
      'afecta bootstraps nuevos — nunca reescribe checkpoints ya creados. ' +
      'Registra el evento en simplifica_admin_audit (sección 16.14).',
  })
  @ApiParam({
    name: 'artifactType',
    enum: ['texto', 'flujo', 'prompt'],
    description: 'Tipo de artefacto administrado',
  })
  @ApiResponse({ status: 200, description: 'Versión publicada' })
  @ApiResponse({
    status: 422,
    description:
      'VALIDATION_ERROR (artifactType inválido o filas no están en approved)',
  })
  @ApiResponse({ status: 404, description: 'NOT_FOUND (la versión no existe)' })
  publishArtifact(
    @Param('artifactType') artifactType: string,
    @Body() body: SimplificaArtifactLifecycleDto,
  ) {
    this.assertArtifactType(artifactType);
    return this.lifecycle.publish(
      artifactType,
      body.version,
      body.performedBy,
      body.reason,
    );
  }

  @Post('config/:artifactType/rollback')
  @UseGuards(SimplificaAdminGuard)
  @ApiOperation({
    summary: 'Revertir una versión de un artefacto administrado',
    description:
      'Transiciona TODAS las filas de una versión del catálogo (texto, ' +
      'flujo o prompt) de published a rolled_back (sección 11.2/11.2.4). ' +
      'No reescribe checkpoints existentes — los próximos bootstraps caen a ' +
      'la última versión published no retirada. Registra el evento en ' +
      'simplifica_admin_audit (sección 16.14).',
  })
  @ApiParam({
    name: 'artifactType',
    enum: ['texto', 'flujo', 'prompt'],
    description: 'Tipo de artefacto administrado',
  })
  @ApiResponse({ status: 200, description: 'Versión revertida' })
  @ApiResponse({
    status: 422,
    description:
      'VALIDATION_ERROR (artifactType inválido o filas no están en published)',
  })
  @ApiResponse({ status: 404, description: 'NOT_FOUND (la versión no existe)' })
  rollbackArtifact(
    @Param('artifactType') artifactType: string,
    @Body() body: SimplificaArtifactLifecycleDto,
  ) {
    this.assertArtifactType(artifactType);
    return this.lifecycle.rollback(
      artifactType,
      body.version,
      body.performedBy,
      body.reason,
    );
  }

  @Post('checkpoints/:sessionId/migrate')
  @UseGuards(SimplificaAdminGuard)
  @ApiOperation({
    summary: 'Migración manual de la versión de flujo de un hilo puntual',
    description:
      'Reasigna flowVersion de UN checkpoint (sección 11.4/16.13). Un hilo ' +
      'nunca migra de versión solo — esta es la única vía, manual y ' +
      'auditada. Rechaza checkpoints terminales y versiones destino cuyo ' +
      'nodeId actual no exista como clave del flujo — nunca inventa un nodo ' +
      'equivalente. Registra el evento en simplifica_admin_audit.',
  })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID de la sesión' })
  @ApiResponse({ status: 200, description: '{ revision, flowVersion }' })
  @ApiResponse({
    status: 409,
    description: 'CHECKPOINT_TERMINAL / REVISION_CONFLICT',
  })
  @ApiResponse({
    status: 422,
    description: 'VALIDATION_ERROR (nodeId no existe en la versión destino)',
  })
  @ApiResponse({
    status: 404,
    description:
      'NOT_FOUND (checkpoint o versión de flujo destino inexistente)',
  })
  migrateCheckpoint(
    @Param('sessionId') sessionId: string,
    @Body() body: SimplificaCheckpointMigrateDto,
  ) {
    return this.checkpointMigration.migrate({
      sessionId,
      targetFlowVersion: body.targetFlowVersion,
      reason: body.reason,
      performedBy: body.performedBy,
    });
  }

  private assertArtifactType(
    artifactType: string,
  ): asserts artifactType is 'texto' | 'flujo' | 'prompt' {
    if (!isSimplificaArtifactType(artifactType)) {
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        `artifactType inválido: '${artifactType}' (esperado texto|flujo|prompt)`,
        { artifactType },
      );
    }
  }
}
