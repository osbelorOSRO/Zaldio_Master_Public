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
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { SettingsService } from './settings.service';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { UpdateTransitionThresholdDto } from './dto/update-transition-threshold.dto';
import { UpdateSignalDeltaDto } from './dto/update-signal-delta.dto';
import { UpdateThreadAssignmentSettingsDto } from './dto/update-thread-assignment-settings.dto';

@ApiTags('Configuración General')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/settings')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@UseInterceptors(TransformInterceptor)
@RequirePermission('configuracion_comercial')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('transition-rules')
  @ApiOperation({
    summary: 'Listar reglas de transición',
    description:
      'Obtiene todas las reglas de transición entre etapas configuradas.',
  })
  @ApiResponse({ status: 200, description: 'Lista de reglas de transición' })
  listTransitionRules() {
    return this.settings.listTransitionRules();
  }

  @Patch('transition-rules/:id')
  @ApiOperation({
    summary: 'Actualizar umbral de transición',
    description: 'Actualiza el score threshold de una regla de transición.',
  })
  @ApiResponse({ status: 200, description: 'Umbral actualizado' })
  @ApiResponse({ status: 404, description: 'Regla no encontrada' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'UUID de la regla de transición',
  })
  updateTransitionThreshold(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransitionThresholdDto,
  ) {
    return this.settings.updateTransitionThreshold(id, body.score_threshold);
  }

  @Get('signal-scoring-rules')
  @ApiOperation({
    summary: 'Listar reglas de scoring',
    description:
      'Obtiene las reglas de puntuación de señales de automatización.',
  })
  @ApiResponse({ status: 200, description: 'Lista de reglas de scoring' })
  listSignalScoringRules() {
    return this.settings.listSignalScoringRules();
  }

  @Patch('signal-scoring-rules/:id')
  @ApiOperation({
    summary: 'Actualizar delta de señal',
    description: 'Actualiza el valor delta de una regla de scoring de señales.',
  })
  @ApiResponse({ status: 200, description: 'Delta actualizado' })
  @ApiResponse({ status: 404, description: 'Regla no encontrada' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'UUID de la regla de scoring',
  })
  updateSignalDelta(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateSignalDeltaDto,
  ) {
    return this.settings.updateSignalDelta(id, body.delta);
  }

  @Get('thread-assignment')
  @ApiOperation({
    summary: 'Obtener política de asignación humana',
    description:
      'Devuelve la política operativa actual para claim, autoasignación y alcance de agentes.',
  })
  @ApiResponse({
    status: 200,
    description: 'Configuración actual de asignación humana',
  })
  getThreadAssignmentSettings() {
    return this.settings.getThreadAssignmentSettings();
  }

  @Patch('thread-assignment')
  @ApiOperation({
    summary: 'Actualizar política de asignación humana',
    description:
      'Actualiza la política del tenant para asignación de threads en modo HUMAN.',
  })
  @ApiResponse({
    status: 200,
    description: 'Configuración de asignación humana actualizada',
  })
  updateThreadAssignmentSettings(
    @Body() body: UpdateThreadAssignmentSettingsDto,
  ) {
    return this.settings.updateThreadAssignmentSettings({
      ...body,
      schedule: body.schedule?.map((entry) => ({
        weekday: entry.weekday,
        start_time: entry.start_time,
        end_time: entry.end_time,
        is_enabled: entry.is_enabled !== false,
      })),
    });
  }
}
