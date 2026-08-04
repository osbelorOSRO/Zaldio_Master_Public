import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Request } from 'express';

import { FileInterceptor } from '@nestjs/platform-express';
import { MetaInboxService } from './meta-inbox.service';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { multerConfig } from '../config/multer.config';
import { SendTextDto } from './dto/send-text.dto';
import { SendThreadMessageDto } from './dto/send-thread-message.dto';
import { SendMediaDto } from './dto/send-media.dto';
import { SendStickerDto } from './dto/send-sticker.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { UpdateThreadControlDto } from './dto/update-thread-control.dto';
import { AssignThreadDto } from './dto/assign-thread.dto';
import { CreateWhatsappContactDto } from './dto/create-whatsapp-contact.dto';
import { EnsureWhatsappThreadDto } from './dto/ensure-whatsapp-thread.dto';
import { WhatsappIdentityResolveDto } from './dto/whatsapp-identity-resolve.dto';
import { WhatsappBlockStatusDto } from './dto/whatsapp-block-status.dto';
import { ListThreadsQueryDto } from './dto/list-threads-query.dto';
import { ListContactsQueryDto } from './dto/list-contacts-query.dto';
import { ListAdLeadStatsQueryDto } from './dto/list-ad-lead-stats-query.dto';
import { ListMessagesQueryDto } from './dto/list-messages-query.dto';
import { UpsertSalesAnalysisDto } from './dto/upsert-sales-analysis.dto';
import {
  CreateCatalogOptionDto,
  UpdateCatalogOptionDto,
} from './dto/catalog-option.dto';
import { ATTENTION_MODES, THREAD_STATUSES } from './thread-domain.constants';

@ApiTags('Bandeja Meta')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/threads')
@UseGuards(PanelJwtAuthGuard)
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class MetaInboxController {
  constructor(private readonly metaInbox: MetaInboxService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar hilos de conversación',
    description:
      'Lista paginada de hilos de Meta Inbox. Los filtros statusView, objectType y attentionMode se aplican en la DB (server-side). La búsqueda de texto se realiza en el cliente.',
  })
  @ApiResponse({ status: 200, description: 'Lista de hilos con paginación' })
  @ApiQuery({
    name: 'limit',
    type: Number,
    required: false,
    description: 'Cantidad por página (1-200, default 50)',
  })
  @ApiQuery({
    name: 'offset',
    type: Number,
    required: false,
    description: 'Offset de paginación (default 0)',
  })
  @ApiQuery({
    name: 'statusView',
    enum: THREAD_STATUSES,
    required: false,
    description: 'Vista de estado: OPEN, ARCHIVED, CLOSED',
  })
  @ApiQuery({
    name: 'objectType',
    enum: ['PAGE', 'INSTAGRAM', 'WHATSAPP', 'FACEBOOK'],
    required: false,
    description: 'Filtrar por canal/proveedor',
  })
  @ApiQuery({
    name: 'attentionMode',
    enum: ATTENTION_MODES,
    required: false,
    description: 'Filtrar por modo de atención',
  })
  @ApiQuery({
    name: 'includeClosed',
    type: Boolean,
    required: false,
    description: 'Incluir CLOSED cuando no se especifica statusView (legado)',
  })
  @ApiQuery({
    name: 'assignmentView',
    enum: ['ALL', 'MINE', 'UNASSIGNED'],
    required: false,
    description:
      'Vista de asignación: ALL, MINE o UNASSIGNED. Para usuarios no-admin se usa MINE por defecto.',
  })
  listThreads(@Req() req: Request, @Query() query: ListThreadsQueryDto) {
    return this.metaInbox.listThreads({
      ...query,
      user: req.userPayload,
    });
  }

  @Get('contacts')
  @ApiOperation({
    summary: 'Listar contactos',
    description:
      'Lista paginada de contactos con filtros por nombre, teléfono y proveedor.',
  })
  @ApiResponse({ status: 200, description: 'Lista de contactos' })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'provider', type: String, required: false })
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  listContacts(@Query() query: ListContactsQueryDto) {
    return this.metaInbox.listContacts(query);
  }

  @Post('contacts/whatsapp')
  @ApiOperation({
    summary: 'Crear contacto WhatsApp',
    description: 'Crea un nuevo contacto WhatsApp en la base de datos.',
  })
  @ApiResponse({ status: 201, description: 'Contacto creado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  createWhatsappContact(@Body() body: CreateWhatsappContactDto) {
    return this.metaInbox.createWhatsappContact(body);
  }

  @Post('contacts/whatsapp/thread')
  @ApiOperation({
    summary: 'Asegurar hilo WhatsApp',
    description:
      'Obtiene o crea un hilo de conversación para un contacto WhatsApp.',
  })
  @ApiResponse({ status: 201, description: 'Hilo asegurado' })
  @ApiResponse({ status: 400, description: 'actorExternalId inválido' })
  ensureWhatsappThread(@Body() body: EnsureWhatsappThreadDto) {
    return this.metaInbox.ensureWhatsappThreadForContact(body.actorExternalId);
  }

  @Post('whatsapp/identity/resolve')
  @ApiOperation({
    summary: 'Resolver identidad WhatsApp',
    description:
      'Resuelve una identidad de WhatsApp a partir de un número o JID.',
  })
  @ApiResponse({ status: 200, description: 'Identidad resuelta' })
  @ApiResponse({ status: 400, description: 'Datos de entrada inválidos' })
  resolveWhatsappIdentity(@Body() body: WhatsappIdentityResolveDto) {
    return this.metaInbox.resolveWhatsappIdentity(body);
  }

  @Post('whatsapp/block-status')
  @ApiOperation({
    summary: 'Actualizar estado de bloqueo WhatsApp',
    description: 'Bloquea o desbloquea un contacto en WhatsApp.',
  })
  @ApiResponse({ status: 200, description: 'Estado de bloqueo actualizado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  updateWhatsappBlockStatus(@Body() body: WhatsappBlockStatusDto) {
    return this.metaInbox.updateWhatsappBlockStatus(body);
  }

  @Get('whatsapp/ad-leads/stats')
  @ApiOperation({
    summary: 'Estadísticas de leads de ads WhatsApp',
    description:
      'Obtiene estadísticas agregadas de leads generados desde anuncios de WhatsApp.',
  })
  @ApiResponse({ status: 200, description: 'Estadísticas de leads' })
  @ApiQuery({ name: 'desde', type: String, required: false })
  @ApiQuery({ name: 'hasta', type: String, required: false })
  listWhatsappAdLeadStats(@Query() query: ListAdLeadStatsQueryDto) {
    return this.metaInbox.listWhatsappAdLeadStats(query);
  }

  @Get('fca/marketplace-leads/stats')
  @ApiOperation({
    summary: 'Estadísticas de leads FCA marketplace',
    description:
      'Obtiene estadísticas agregadas de leads desde Facebook Marketplace.',
  })
  @ApiResponse({ status: 200, description: 'Estadísticas de leads FCA' })
  @ApiQuery({ name: 'desde', type: String, required: false })
  @ApiQuery({ name: 'hasta', type: String, required: false })
  listFcaMarketplaceLeadStats(@Query() query: ListAdLeadStatsQueryDto) {
    return this.metaInbox.listFcaMarketplaceLeadStats(query);
  }

  @Get('thread-assignment')
  @ApiOperation({
    summary: 'Obtener política de asignación humana',
    description:
      'Devuelve la política operativa actual para claim, autoasignación y alcance. Lectura pública para el panel; la edición vive en settings.',
  })
  @ApiResponse({
    status: 200,
    description: 'Configuración actual de asignación humana',
  })
  getThreadAssignmentSettingsSnapshot() {
    return this.metaInbox.getThreadAssignmentSettingsSnapshot();
  }

  @Get(':sessionId/messages')
  @ApiOperation({
    summary: 'Listar mensajes de un hilo',
    description:
      'Obtiene los mensajes de un hilo de conversación por su sessionId.',
  })
  @ApiResponse({ status: 200, description: 'Lista de mensajes del hilo' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({
    name: 'sessionId',
    type: String,
    description: 'ID único del hilo de conversación',
  })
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

  @Get('supervision/queue')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('metricas_supervision')
  @ApiOperation({
    summary: 'Snapshot de supervisión de cola humana',
    description:
      'Cola humana ordenada por espera hábil descendente, contadores de alerta y carga por agente. Requiere permiso metricas_supervision.',
  })
  @ApiResponse({ status: 200, description: 'Snapshot de supervisión' })
  @ApiResponse({ status: 403, description: 'Permiso insuficiente' })
  getQueueSupervision() {
    return this.metaInbox.getQueueSupervisionSnapshot();
  }

  @Get(':sessionId/assignment-candidates')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('supervision_threads')
  @ApiOperation({
    summary: 'Listar candidatos de asignación',
    description:
      'Devuelve los usuarios elegibles y disponibles para recibir el thread según las reglas actuales.',
  })
  @ApiResponse({ status: 200, description: 'Lista de candidatos' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  listAssignmentCandidates(
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
  ) {
    return this.metaInbox.listAssignmentCandidates(sessionId, req.userPayload!);
  }

  @Get('stage-templates/:stageActual')
  @ApiOperation({
    summary: 'Obtener plantillas de etapa',
    description:
      'Devuelve las plantillas de conversación disponibles para una etapa dada.',
  })
  @ApiResponse({ status: 200, description: 'Plantillas de la etapa' })
  @ApiResponse({ status: 404, description: 'Etapa no encontrada' })
  @ApiParam({
    name: 'stageActual',
    type: String,
    description: 'Nombre de la etapa actual',
  })
  getStageTemplatePaths(@Param('stageActual') stageActual: string) {
    return this.metaInbox.getStageTemplatePaths(stageActual);
  }

  @Post(':sessionId/send-text')
  @ApiOperation({
    summary: 'Enviar texto a hilo',
    description: 'Envía un mensaje de texto a un hilo de conversación.',
  })
  @ApiResponse({ status: 201, description: 'Mensaje enviado' })
  @ApiResponse({ status: 400, description: 'Texto vacío' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  sendText(
    @Param('sessionId') sessionId: string,
    @Body() body: SendTextDto,
    @Req() req: Request,
  ) {
    return this.metaInbox.sendText(
      sessionId,
      body.text.trim(),
      req.userPayload!,
      body.idempotencyKey?.trim(),
    );
  }

  @Post(':sessionId/send-message')
  @ApiOperation({
    summary: 'Enviar mensaje enriquecido',
    description:
      'Envía un mensaje con texto opcional, URL de media y caption a un hilo.',
  })
  @ApiResponse({ status: 201, description: 'Mensaje enviado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  sendThreadMessage(
    @Param('sessionId') sessionId: string,
    @Body() body: SendThreadMessageDto,
    @Req() req: Request,
  ) {
    return this.metaInbox.sendThreadMessage(
      {
        ...body,
        sessionId,
        senderType: 'HUMAN',
        text: body.text?.trim(),
        caption: body.caption?.trim(),
        mediaUrl: body.mediaUrl?.trim(),
      },
      req.userPayload!,
    );
  }

  @Post(':sessionId/send-media')
  @ApiOperation({
    summary: 'Enviar archivo multimedia',
    description:
      'Sube y envía un archivo multimedia (imagen, audio, video, documento) a un hilo.',
  })
  @ApiResponse({ status: 201, description: 'Archivo enviado' })
  @ApiResponse({ status: 400, description: 'Archivo no recibido o inválido' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  @UseInterceptors(FileInterceptor('file', multerConfig))
  sendMedia(
    @Param('sessionId') sessionId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: SendMediaDto,
    @Req() req: Request,
  ) {
    if (!file) throw new BadRequestException('Archivo no recibido');
    return this.metaInbox.sendMedia(
      sessionId,
      file,
      body.caption?.trim(),
      req.userPayload!,
      body.idempotencyKey?.trim(),
    );
  }

  @Post(':sessionId/send-sticker')
  @ApiOperation({
    summary: 'Enviar sticker',
    description: 'Envía un sticker desde la galería al hilo de WhatsApp.',
  })
  @ApiResponse({ status: 201, description: 'Sticker enviado' })
  @ApiResponse({ status: 400, description: 'URL inválida' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  sendSticker(
    @Param('sessionId') sessionId: string,
    @Body() body: SendStickerDto,
    @Req() req: Request,
  ) {
    return this.metaInbox.sendSticker(
      sessionId,
      body.url.trim(),
      req.userPayload!,
      body.idempotencyKey?.trim(),
    );
  }

  @Patch(':sessionId/contact')
  @ApiOperation({
    summary: 'Actualizar contacto del hilo',
    description: 'Actualiza los datos del contacto asociado a un hilo.',
  })
  @ApiResponse({ status: 200, description: 'Contacto actualizado' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  updateContact(
    @Param('sessionId') sessionId: string,
    @Body() body: UpdateContactDto,
  ) {
    return this.metaInbox.updateContact(sessionId, body);
  }

  @Patch(':sessionId/control')
  @ApiOperation({
    summary: 'Actualizar control del hilo',
    description: 'Cambia el modo de atención, etapa o asignación de un hilo.',
  })
  @ApiResponse({ status: 200, description: 'Control actualizado' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  updateThreadControl(
    @Param('sessionId') sessionId: string,
    @Body() body: UpdateThreadControlDto,
  ) {
    return this.metaInbox.updateThreadControl(sessionId, body);
  }

  @Post(':sessionId/reopen')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('supervision_threads')
  @ApiOperation({
    summary: 'Reabrir hilo',
    description: 'Reabre un hilo de conversación cerrado.',
  })
  @ApiResponse({ status: 200, description: 'Hilo reabierto' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  reopenThread(@Param('sessionId') sessionId: string) {
    return this.metaInbox.reopenThread(sessionId);
  }

  @Post(':sessionId/claim')
  @ApiOperation({
    summary: 'Tomar hilo humano',
    description:
      'Asigna a usuario actual un hilo en modo HUMAN que aún no tiene dueño.',
  })
  @ApiResponse({ status: 201, description: 'Hilo asignado al usuario actual' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  claimThread(@Param('sessionId') sessionId: string, @Req() req: Request) {
    return this.metaInbox.claimThread(sessionId, req.userPayload!);
  }

  @Post(':sessionId/release')
  @ApiOperation({
    summary: 'Liberar hilo humano',
    description:
      'Devuelve a la cola un hilo en modo HUMAN que estaba asignado.',
  })
  @ApiResponse({ status: 201, description: 'Hilo liberado a la cola' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  releaseThread(@Param('sessionId') sessionId: string, @Req() req: Request) {
    return this.metaInbox.releaseThread(sessionId, req.userPayload!);
  }

  @Post(':sessionId/assign')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('supervision_threads')
  @ApiOperation({
    summary: 'Reasignar hilo humano',
    description:
      'Asigna manualmente un hilo en modo HUMAN a un usuario específico.',
  })
  @ApiResponse({ status: 201, description: 'Hilo reasignado' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  assignThread(
    @Param('sessionId') sessionId: string,
    @Body() body: AssignThreadDto,
    @Req() req: Request,
  ) {
    return this.metaInbox.assignThread(
      sessionId,
      body.userId,
      req.userPayload!,
    );
  }

  @Put(':sessionId/sales-analysis')
  @ApiOperation({
    summary: 'Crear o actualizar análisis de venta',
    description: 'Inserta o actualiza el análisis de venta asociado a un hilo.',
  })
  @ApiResponse({ status: 200, description: 'Análisis guardado' })
  @ApiResponse({ status: 404, description: 'Hilo no encontrado' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  upsertSalesAnalysis(
    @Param('sessionId') sessionId: string,
    @Body() body: UpsertSalesAnalysisDto,
  ) {
    return this.metaInbox.upsertSalesAnalysis(sessionId, body);
  }

  @Get(':sessionId/sales-analysis')
  @ApiOperation({
    summary: 'Obtener análisis de venta',
    description: 'Devuelve el análisis de venta de un hilo si existe.',
  })
  @ApiResponse({ status: 200, description: 'Análisis de venta' })
  @ApiResponse({ status: 404, description: 'No hay análisis para este hilo' })
  @ApiParam({ name: 'sessionId', type: String, description: 'ID del hilo' })
  getSalesAnalysis(@Param('sessionId') sessionId: string) {
    return this.metaInbox.getSalesAnalysis(sessionId);
  }

  @Get('lead-catalog')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('configuracion_comercial')
  @ApiOperation({
    summary: 'Listar catálogo de leads',
    description: 'Obtiene el catálogo de opciones de leads configuradas.',
  })
  @ApiResponse({ status: 200, description: 'Catálogo de leads' })
  listLeadCatalog() {
    return this.metaInbox.listLeadCatalog();
  }

  @Post('lead-catalog')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('configuracion_comercial')
  @ApiOperation({
    summary: 'Crear opción de catálogo',
    description: 'Agrega una nueva opción al catálogo de leads.',
  })
  @ApiResponse({ status: 201, description: 'Opción creada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  createLeadCatalogOption(@Body() body: CreateCatalogOptionDto) {
    return this.metaInbox.createLeadCatalogOption(body);
  }

  @Patch('lead-catalog/:id')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('configuracion_comercial')
  @ApiOperation({
    summary: 'Actualizar opción de catálogo',
    description: 'Actualiza una opción existente del catálogo de leads.',
  })
  @ApiResponse({ status: 200, description: 'Opción actualizada' })
  @ApiResponse({ status: 404, description: 'Opción no encontrada' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'ID de la opción de catálogo',
  })
  updateLeadCatalogOption(
    @Param('id') id: string,
    @Body() body: UpdateCatalogOptionDto,
  ) {
    return this.metaInbox.updateLeadCatalogOption(id, body);
  }
}
