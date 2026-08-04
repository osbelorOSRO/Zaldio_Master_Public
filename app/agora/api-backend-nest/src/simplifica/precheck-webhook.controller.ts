import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PrecheckWebhookHmacGuard } from '../shared/guards';
import { PrecheckJobCompletedDto } from './dto/precheck-job-completed.dto';
import { SimplificaCommercialCheckRepository } from './repositories/commercial-check.repository';
import { SimplificaEvaluationCompletionService } from './services/evaluation-completion.service';
import { isTerminalEvaluationStatus } from './constants/evaluation.constants';

/**
 * Receptor del push de finalización de job de precheck-service
 * (ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28,
 * docs-internal/activos). Camino primario para enterarse de que un job
 * terminó — reemplaza, para los checks que ya empujan, el polling
 * job-por-job de `evaluation-poll.processor.ts` (que se mantiene activo
 * como red de seguridad mientras ambos caminos corren en paralelo, ver el
 * ADR, fase 2).
 *
 * Responde 200 recién después de que la cadena completa tuvo éxito
 * (`completeWithDecision`/`completeTechnical` incluyen encolar el callback
 * hacia SIMPLIFICA) — cualquier falla en el medio propaga la excepción, Nest
 * responde 5xx, y precheck-service reintenta la entrega completa. Nunca se
 * marca "recibido" un push cuyo procesamiento quedó a medias.
 */
@ApiTags('SIMPLIFICA')
@Controller('simplifica/precheck')
@UseGuards(PrecheckWebhookHmacGuard)
export class PrecheckWebhookController {
  private readonly logger = new Logger(PrecheckWebhookController.name);

  constructor(
    private readonly repo: SimplificaCommercialCheckRepository,
    private readonly completion: SimplificaEvaluationCompletionService,
  ) {}

  @Post('job-completed')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Push de precheck-service: un job llegó a estado terminal',
    description:
      'Reemplaza el polling de /status job-por-job. Cubre los 4 modes (habilitacion/portabilidad/salto_rut/salto_rut_linea) y los 3 validationTypes (monoLine/multiLine/saltoMovistar) por igual — la forma del push no depende del tipo de check.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Procesado (o ya lo estaba) de punta a punta, incluido el callback a SIMPLIFICA.',
  })
  async jobCompleted(
    @Body() body: PrecheckJobCompletedDto,
  ): Promise<{ received: true }> {
    const row = await this.repo.findByPrecheckJobId(body.jobId);
    if (!row) {
      // No hay commercial_check para este jobId — push huérfano (job que
      // backend nunca llegó a crear del lado suyo, o ya limpiado). No es un
      // fallo transitorio nuestro que precheck deba seguir reintentando.
      this.logger.warn(
        `push de precheck sin commercial_check correspondiente jobId=${body.jobId} mode=${body.mode}`,
      );
      return { received: true };
    }

    if (isTerminalEvaluationStatus(row.evaluationStatus)) {
      // Ya se resolvió (p.ej. el poll worker llegó primero, o este es un
      // reintento de un push ya procesado) — ensureCallback es idempotente,
      // así que reafirmar el callback acá es seguro y barato, nunca duplica
      // la entrega a SIMPLIFICA (idempotencyKey determinística).
      await this.completion.ensureCallback(row, body.mode, body.jobId, null);
      return { received: true };
    }

    switch (body.status) {
      case 'completed':
        await this.completion.completeWithDecision(
          row.commercialCheckId,
          body.jobId,
          body.mode,
        );
        break;
      case 'error':
        await this.completion.completeTechnical(
          row.commercialCheckId,
          body.jobId,
          body.mode,
          'failed',
        );
        break;
      case 'timeout':
        await this.completion.completeTechnical(
          row.commercialCheckId,
          body.jobId,
          body.mode,
          'timed_out',
        );
        break;
    }

    return { received: true };
  }
}
