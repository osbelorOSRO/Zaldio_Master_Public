import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { UpdateFcaConfigDto } from './dto/update-fca-config.dto';
import { UpsertFcaSessionDto } from './dto/upsert-fca-session.dto';
import { UpdateFcaSessionDto } from './dto/update-fca-session.dto';
import {
  DEFAULT_FCA_SESSION_KEY,
  FcaConfigService,
} from './fca-config.service';

@ApiTags('Configuración FCA')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/facebook-settings')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('integraciones')
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class FcaConfigController {
  constructor(private readonly service: FcaConfigService) {}

  // --- Compatibilidad hacia atrás: opera siempre sobre la sesión "default" ---

  @Get()
  @ApiOperation({
    summary: 'Obtener configuración FCA (sesión default)',
    description:
      'Devuelve la configuración de la sesión "default" del bridge de Facebook (FCA).',
  })
  @ApiResponse({ status: 200, description: 'Configuración FCA' })
  get() {
    return this.service.get(DEFAULT_FCA_SESSION_KEY);
  }

  @Get('reveal/:field')
  @ApiOperation({
    summary: 'Revelar campo secreto (sesión default)',
    description: 'Revela el valor de un campo sensible de la sesión "default".',
  })
  @ApiResponse({ status: 200, description: 'Valor del campo' })
  async reveal(@Param('field') field: string) {
    const value = await this.service.reveal(DEFAULT_FCA_SESSION_KEY, field);
    return { value };
  }

  @Get('mqtt-status')
  @ApiOperation({
    summary: 'Estado MQTT de FCA (sesión default)',
    description:
      'Devuelve el estado de la conexión MQTT de la sesión "default".',
  })
  @ApiResponse({ status: 200, description: 'Estado MQTT' })
  getMqttStatus() {
    return (
      this.service.getMqttStatus(DEFAULT_FCA_SESSION_KEY) ?? {
        mqtt_connected: null,
      }
    );
  }

  @Patch()
  @ApiOperation({
    summary: 'Actualizar configuración FCA (sesión default)',
    description: 'Actualiza la configuración de la sesión "default".',
  })
  @ApiResponse({ status: 200, description: 'Configuración actualizada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  update(@Body() dto: UpdateFcaConfigDto) {
    const { enabled, ...rest } = dto;
    return this.service.upsert(DEFAULT_FCA_SESSION_KEY, {
      ...rest,
      ...(enabled !== undefined ? { enabled: enabled === 'true' } : {}),
    });
  }

  // --- Multi-sesión ---

  @Get('sessions')
  @ApiOperation({
    summary: 'Listar sesiones FCA',
    description: 'Devuelve todas las sesiones de Facebook configuradas.',
  })
  @ApiResponse({ status: 200, description: 'Lista de sesiones FCA' })
  listSessions() {
    return this.service.list();
  }

  @Post('sessions')
  @ApiOperation({
    summary: 'Crear sesión FCA',
    description: 'Crea (o reemplaza) una sesión de Facebook.',
  })
  @ApiResponse({ status: 200, description: 'Sesión creada/actualizada' })
  createSession(@Body() dto: UpsertFcaSessionDto) {
    return this.service.upsert(dto.session_key, dto);
  }

  @Get('sessions/:sessionKey')
  @ApiOperation({ summary: 'Obtener una sesión FCA' })
  @ApiParam({ name: 'sessionKey', type: String })
  getSession(@Param('sessionKey') sessionKey: string) {
    return this.service.get(sessionKey);
  }

  @Patch('sessions/:sessionKey')
  @ApiOperation({ summary: 'Actualizar una sesión FCA' })
  @ApiParam({ name: 'sessionKey', type: String })
  updateSession(
    @Param('sessionKey') sessionKey: string,
    @Body() dto: UpdateFcaSessionDto,
  ) {
    return this.service.upsert(sessionKey, dto);
  }

  @Delete('sessions/:sessionKey')
  @ApiOperation({ summary: 'Eliminar una sesión FCA' })
  @ApiParam({ name: 'sessionKey', type: String })
  removeSession(@Param('sessionKey') sessionKey: string) {
    return this.service.remove(sessionKey);
  }

  @Get('sessions/:sessionKey/reveal/:field')
  @ApiOperation({ summary: 'Revelar campo secreto de una sesión FCA' })
  @ApiParam({ name: 'sessionKey', type: String })
  @ApiParam({ name: 'field', type: String })
  async revealSession(
    @Param('sessionKey') sessionKey: string,
    @Param('field') field: string,
  ) {
    const value = await this.service.reveal(sessionKey, field);
    return { value };
  }

  @Get('sessions/:sessionKey/mqtt-status')
  @ApiOperation({ summary: 'Estado MQTT de una sesión FCA' })
  @ApiParam({ name: 'sessionKey', type: String })
  getSessionMqttStatus(@Param('sessionKey') sessionKey: string) {
    return this.service.getMqttStatus(sessionKey) ?? { mqtt_connected: null };
  }
}
