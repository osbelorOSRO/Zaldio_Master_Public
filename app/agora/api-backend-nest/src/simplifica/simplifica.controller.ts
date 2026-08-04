import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { SimplificaAuthGuard } from '../shared/guards';
import { N8nCommercialCheckCreateDto } from '../meta-inbox/dto/n8n-commercial-check.dto';
import { SimplificaEvaluationRequestService } from './services/evaluation-request.service';
import { SimplificaBootstrapRepository } from './repositories/bootstrap.repository';
import { SimplificaSlotsRepository } from './repositories/slots.repository';
import { SimplificaCheckpointRepository } from './repositories/checkpoint.repository';
import { SimplificaCommercialCheckCreateDto } from './dto/commercial-check.dto';
import {
  PrecheckLine,
  PrecheckLineType,
  PrecheckMode,
} from './precheck/precheck.types';

/** Flujos SIMPLIFICA cuyo Check 2 evalúa líneas prepago en vez de postpago. */
const PREPAGO_PORTABILIDAD_FLOWS = new Set(['portabilidad_prepago']);

@ApiTags('SIMPLIFICA')
@Controller('simplifica')
@UseGuards(SimplificaAuthGuard)
export class SimplificaController {
  private readonly logger = new Logger(SimplificaController.name);

  constructor(
    private readonly metaInbox: MetaInboxService,
    private readonly evaluationRequest: SimplificaEvaluationRequestService,
    private readonly bootstrapRepo: SimplificaBootstrapRepository,
    private readonly slotsRepo: SimplificaSlotsRepository,
    private readonly checkpointRepo: SimplificaCheckpointRepository,
  ) {}

  @Post('commercial-checks')
  @ApiOperation({
    summary: 'Solicitar evaluación de elegibilidad (directo a precheck)',
    description:
      'Crea la evaluación y la envía directo a precheck-service, sin N8N.',
  })
  @ApiResponse({
    status: 201,
    description: 'Evaluación creada y enviada a precheck',
  })
  async createCommercialCheck(
    @Body() body: SimplificaCommercialCheckCreateDto,
  ) {
    const sessionId = body.sessionId;
    const isNativeSimplificaCheck = isNativeCheck(body);
    this.logger.log(
      `[SIMPLIFICA:CONTROLLER] commercial-checks sessionId=${sessionId} checkType=${body.checkType}`,
    );

    const thread = await this.bootstrapRepo.findThreadBySessionId(sessionId);
    if (!thread) {
      if (isNativeSimplificaCheck) {
        throw new NotFoundException(
          'Thread no encontrado para evaluación SIMPLIFICA',
        );
      }
      this.logger.warn(
        `[SIMPLIFICA:CONTROLLER] thread not found, falling back to legacy`,
      );
      return this.metaInbox.createCommercialCheckForAutomation(
        body as N8nCommercialCheckCreateDto,
      );
    }
    this.logger.log(
      `[SIMPLIFICA:CONTROLLER] thread found: attentionMode=${thread.attentionMode}`,
    );

    const rutSlot = await this.slotsRepo.findBySessionAndType(
      sessionId,
      'rut' as any,
    );
    const rut = rutSlot?.normalizedValue
      ? String(rutSlot.normalizedValue)
      : undefined;
    this.logger.log(
      `[SIMPLIFICA:CONTROLLER] rut=${rut ? 'found' : 'NOT_FOUND'}`,
    );

    if (!rut) {
      if (isNativeSimplificaCheck) {
        throw new BadRequestException(
          'RUT no encontrado en slots SIMPLIFICA para la evaluación',
        );
      }
      this.logger.warn(
        `[SIMPLIFICA:CONTROLLER] no RUT, falling back to legacy`,
      );
      return this.metaInbox.createCommercialCheckForAutomation(
        body as N8nCommercialCheckCreateDto,
      );
    }

    const lineaSlots = await this.slotsRepo.findAllBySession(sessionId);
    const telefonos = lineaSlots
      .filter((s) => s.slotType === 'telefono' && s.normalizedValue)
      .map((s) => String(s.normalizedValue));

    // El tipo de línea que Check 2 evalúa depende del trámite real de la
    // sesión, no de un valor fijo: portabilidad_prepago y portabilidad_postpago
    // comparten checkType "lineas"/stageActual "check_2_lineas" y son
    // indistinguibles sin esto (bug confirmado en vivo 2026-07-27 — toda línea
    // de portabilidad prepago se evaluaba como postpago). El checkpoint
    // (simplifica_checkpoints.flow_id, no threads.thread_flow — ese es un
    // campo del pipeline de leads sin relación con el flujo SIMPLIFICA activo)
    // es la única fuente confiable de "qué flujo está corriendo esta sesión".
    const checkpoint = await this.checkpointRepo.findBySessionId(sessionId);
    const lineType: PrecheckLineType = PREPAGO_PORTABILIDAD_FLOWS.has(
      checkpoint?.flowId ?? '',
    )
      ? 'prepago'
      : 'postpago';
    const telefonoLines =
      telefonos.length > 0
        ? telefonos.map((t) => ({ number: t, type: lineType }))
        : undefined;
    this.logger.log(
      `[SIMPLIFICA:CONTROLLER] lines=${telefonos.length} lineType=${lineType} checkpointFlowId=${checkpoint?.flowId ?? 'none'}`,
    );

    const lineCount = readLineCount(
      lineaSlots.find((s) => s.slotType === 'cantidad_lineas')?.normalizedValue,
    );
    const target = resolveEvaluationTarget({
      body,
      legacyFlowId:
        checkpoint?.flowId === 'portabilidad_prepago'
          ? 'portabilidad_prepago'
          : thread.attentionMode === 'master'
            ? 'master'
            : 'portabilidad_postpago',
      telefonoLines,
      lineCount,
    });
    this.logger.log(
      `[SIMPLIFICA:CONTROLLER] calling requestEvaluation rut=${rut} lines=${target.lines?.length ?? 0} mode=${target.mode} stageActual=${body.stageActual}`,
    );

    try {
      const result = await this.evaluationRequest.requestEvaluation({
        sessionId,
        flowId: target.flowId,
        mode: target.mode,
        rut,
        lines: target.lines,
        lineCount: target.lineCount,
      });
      this.logger.log(
        `[SIMPLIFICA:CONTROLLER] requestEvaluation OK: ${JSON.stringify(result)}`,
      );
      return result;
    } catch (err: any) {
      if (isNativeSimplificaCheck) {
        throw err;
      }
      this.logger.warn(
        `[SIMPLIFICA:CONTROLLER] requestEvaluation FAILED: ${err?.message || err}`,
      );
      return this.metaInbox.createCommercialCheckForAutomation(
        body as N8nCommercialCheckCreateDto,
      );
    }
  }

  @Get('commercial-checks/:sessionId')
  @ApiOperation({
    summary: 'Consultar última evaluación de elegibilidad por hilo',
    description:
      'Devuelve el commercial check más reciente por tipo para el sessionId.',
  })
  @ApiParam({
    name: 'sessionId',
    type: String,
    description: 'sessionId del hilo/conversación',
  })
  @ApiResponse({ status: 200, description: 'Commercial checks del hilo' })
  getLatestCommercialChecks(@Param('sessionId') sessionId: string) {
    return this.metaInbox.getLatestCommercialChecksForSession(sessionId);
  }
}

function isNativeCheck(body: SimplificaCommercialCheckCreateDto): boolean {
  return (
    body.checkType === 'habilitacion' ||
    body.checkType === 'salto_rut' ||
    body.checkType === 'salto_rut_linea' ||
    body.stageActual === 'check_habilitacion' ||
    body.stageActual === 'check_salto_rut_linea'
  );
}

function readLineCount(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function resolveEvaluationTarget(input: {
  body: SimplificaCommercialCheckCreateDto;
  legacyFlowId: string;
  telefonoLines?: PrecheckLine[];
  lineCount?: number;
}): {
  flowId: string;
  mode: PrecheckMode;
  lines?: PrecheckLine[];
  lineCount?: number;
} {
  if (
    input.body.checkType === 'habilitacion' ||
    input.body.stageActual === 'check_habilitacion'
  ) {
    if (input.lineCount === undefined) {
      throw new BadRequestException(
        'cantidad_lineas no encontrado en slots SIMPLIFICA para check_habilitacion',
      );
    }
    return {
      flowId: 'linea_nueva',
      mode: 'habilitacion',
      lineCount: input.lineCount,
    };
  }

  if (
    input.body.checkType === 'salto_rut_linea' ||
    input.body.stageActual === 'check_salto_rut_linea'
  ) {
    const lines = (input.telefonoLines ?? []).map((line) => ({
      ...line,
      type: 'prepago' as const,
    }));
    return { flowId: 'salto_prepago', mode: 'salto_rut_linea', lines };
  }

  if (input.body.checkType === 'salto_rut') {
    return { flowId: 'salto_prepago', mode: 'salto_rut' };
  }

  const isCheck1 = input.body.stageActual === 'check_1_rut';
  return {
    flowId: input.legacyFlowId,
    mode: isCheck1 ? 'habilitacion' : 'portabilidad',
    lines: isCheck1 ? undefined : input.telefonoLines,
    lineCount: isCheck1 ? undefined : input.lineCount,
  };
}
