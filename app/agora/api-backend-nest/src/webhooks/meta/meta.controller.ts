import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  Controller,
  Get,
  Post,
  Query,
  Res,
  Body,
  Logger,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { MetaService } from './meta.service';
import { MetaWebhookHmacGuard } from './meta-webhook-hmac.guard';
import { getRuntimeSecret } from '../../shared/runtime-secrets';
import type { MetaWebhookPayload } from '@agora/contracts/meta';

@ApiTags('Webhooks Meta')
@Controller('webhooks/meta')
export class MetaController {
  private readonly logger = new Logger(MetaController.name);

  constructor(private readonly metaService: MetaService) {}

  // nestjs-doctor-ignore-next-line security/require-guards-on-endpoints -- handshake público de Meta (verify_token en query, no JWT); ruta congelada en CLAUDE.md, coordinada con el dashboard de Meta. El POST de abajo sí usa MetaWebhookHmacGuard
  @Get()
  @ApiOperation({
    summary: 'Verificar webhook Meta',
    description:
      'Endpoint de verificación de webhook usado por Meta/WhatsApp/Instagram al configurar el webhook.',
  })
  @ApiResponse({ status: 200, description: 'Challenge verificado' })
  @ApiResponse({ status: 403, description: 'Verify token inválido' })
  async verify(
    @Query('hub.mode') mode: string,
    @Query('hub.challenge') challenge: string,
    @Query('hub.verify_token') verifyToken: string,
    @Res() res: Response,
  ) {
    const storedVerifyToken = await getRuntimeSecret('META_VERIFY_TOKEN');
    const storedVerifyIgToken = await getRuntimeSecret('META_IG_VERIFY_TOKEN');
    const VERIFY_TOKENS = [storedVerifyToken, storedVerifyIgToken];

    if (mode === 'subscribe' && VERIFY_TOKENS.includes(verifyToken)) {
      this.logger.log('Meta webhook verificado');
      return res.status(200).send(challenge);
    }

    this.logger.warn('Meta webhook verify fallido');
    return res.sendStatus(403);
  }

  @Post()
  @UseGuards(MetaWebhookHmacGuard)
  @ApiOperation({
    summary: 'Recibir evento Meta',
    description:
      'Recibe eventos entrantes desde Meta (mensajes, actualizaciones de estado).',
  })
  @ApiResponse({ status: 200, description: 'Evento recibido' })
  async receive(@Body() body: MetaWebhookPayload) {
    this.logger.debug(
      `Webhook Meta recibido: object=${body?.object} entries=${Array.isArray(body?.entry) ? body.entry.length : 0}`,
    );

    void this.metaService.handleEvent(body).catch((error) => {
      this.logger.error('Error procesando evento Meta', error?.stack || error);
    });

    return 'EVENT_RECEIVED';
  }
}
