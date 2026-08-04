import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { FcaInternalTokenGuard } from '../shared/guards';
import {
  DEFAULT_FCA_SESSION_KEY,
  FcaConfigService,
} from '../fca-config/fca-config.service';
import type { FcaSessionConfig, FcaStatusUpdate } from '@agora/contracts/fb';
import {
  IWebsocketNotifierGateway,
  WEBSOCKET_NOTIFIER_GATEWAY,
} from '../websocket-notifier/interfaces/websocket-notifier-gateway.interface';

@ApiTags('Interno')
@Controller('internal/fca')
@UseGuards(FcaInternalTokenGuard)
export class FcaConfigInternalController {
  constructor(
    private readonly fcaConfig: FcaConfigService,
    @Inject(WEBSOCKET_NOTIFIER_GATEWAY)
    private readonly wsNotifier: IWebsocketNotifierGateway,
  ) {}

  @Get('config')
  @ApiOperation({
    summary: 'Obtener configuración FCA interna (deprecado)',
    description:
      'Endpoint interno legado para obtener la configuración de la sesión "default". Preferir GET /internal/fca/sessions.',
  })
  @ApiResponse({ status: 200, description: 'Configuración interna FCA' })
  async getConfig() {
    const app_state = await this.fcaConfig.getSecret(
      DEFAULT_FCA_SESSION_KEY,
      'app_state',
    );
    const row = await this.fcaConfig.get(DEFAULT_FCA_SESSION_KEY);
    return {
      app_state,
      enabled: String(row.enabled ?? false),
      fb_backend_url: null,
    };
  }

  @Get('sessions')
  @ApiOperation({
    summary: 'Listar sesiones FCA habilitadas',
    description:
      'Endpoint interno consumido por fb-go al arrancar: una sesión = una conexión MQTT independiente.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de sesiones FCA habilitadas',
  })
  async getSessions(): Promise<FcaSessionConfig[]> {
    const rows = await this.fcaConfig.listEnabledInternal();
    return rows.map((row) => ({
      sessionKey: String(row.session_key),
      displayName: (row.display_name as string | null) ?? null,
      enabled: Boolean(row.enabled),
      appState: (row.app_state as string | null) ?? null,
    }));
  }

  @Get('mqtt-statuses')
  @ApiOperation({
    summary: 'Snapshot de estados MQTT conocidos',
    description:
      'Endpoint interno consumido por panel_websocket al conectar un socket nuevo, para empujarle el último estado real conocido sin depender de que llegue justo en el próximo evento en vivo.',
  })
  @ApiResponse({ status: 200, description: 'Estados MQTT por sesión' })
  getMqttStatuses() {
    return this.fcaConfig.listAllMqttStatuses();
  }

  @Post('status')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Actualizar estado FCA',
    description:
      'Endpoint interno para actualizar el estado de conexión MQTT de una sesión FCA.',
  })
  @ApiResponse({ status: 200, description: 'Estado actualizado' })
  async updateStatus(@Body() body: FcaStatusUpdate) {
    const sessionKey = body.sessionKey || DEFAULT_FCA_SESSION_KEY;

    await this.fcaConfig.updateStatusFields(sessionKey, {
      fb_user_id: body.fb_user_id,
      fb_user_name: body.fb_user_name,
    });

    if (body.mqtt_event) {
      this.fcaConfig.setMqttStatus(sessionKey, {
        mqtt_connected: body.mqtt_connected ?? false,
        event: body.mqtt_event,
        fb_user_id: body.fb_user_id,
        fb_user_name: body.fb_user_name,
      });
      await this.wsNotifier.notificarFcaMqttStatus({
        sessionKey,
        mqtt_connected: body.mqtt_connected ?? false,
        event: body.mqtt_event,
        fb_user_id: body.fb_user_id,
        fb_user_name: body.fb_user_name,
      });
    }

    return { ok: true };
  }
}
