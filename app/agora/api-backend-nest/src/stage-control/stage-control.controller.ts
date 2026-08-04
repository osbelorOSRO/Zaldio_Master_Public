import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
} from '@nestjs/swagger';
import { Request } from 'express';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { StageControlService } from './stage-control.service';
import { SaveNoteDto } from './dto/save-note.dto';
import { AdvanceStageDto } from './dto/advance-stage.dto';
import { StageActionDto } from './dto/stage-action.dto';

@ApiTags('Gestión de etapas')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/thread-stages')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('configuracion_comercial')
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class StageControlController {
  constructor(private readonly service: StageControlService) {}

  @Get(':sessionId')
  @ApiOperation({ summary: 'Historial de etapas de un thread' })
  @ApiParam({ name: 'sessionId', type: String })
  getThread(@Param('sessionId') sessionId: string) {
    return this.service.getThreadStageControl(sessionId);
  }

  @Get('options/:stage')
  @ApiOperation({ summary: 'Opciones de avance disponibles para una etapa' })
  @ApiParam({ name: 'stage', type: String })
  getOptions(@Param('stage') stage: string) {
    return this.service.getStageOptions(stage);
  }

  @Post(':sessionId/note')
  @ApiOperation({ summary: 'Guardar anotación en la etapa activa' })
  @ApiParam({ name: 'sessionId', type: String })
  saveNote(
    @Param('sessionId') sessionId: string,
    @Body() dto: SaveNoteDto,
    @Req() req: Request,
  ) {
    return this.service.saveNote(sessionId, dto, req.userPayload!.id);
  }

  @Post(':sessionId/advance')
  @ApiOperation({ summary: 'Avanzar al siguiente stage' })
  @ApiParam({ name: 'sessionId', type: String })
  advance(
    @Param('sessionId') sessionId: string,
    @Body() dto: AdvanceStageDto,
    @Req() req: Request,
  ) {
    return this.service.advanceStage(sessionId, dto, req.userPayload!.id);
  }

  @Post(':sessionId/actions')
  @ApiOperation({ summary: 'Archivar o cerrar el flujo de etapas' })
  @ApiParam({ name: 'sessionId', type: String })
  action(
    @Param('sessionId') sessionId: string,
    @Body() dto: StageActionDto,
    @Req() req: Request,
  ) {
    return this.service.executeAction(sessionId, dto, req.userPayload!.id);
  }

  @Patch(':sessionId/unarchive')
  @ApiOperation({ summary: 'Reactivar etapa archivada' })
  @ApiParam({ name: 'sessionId', type: String })
  unarchive(@Param('sessionId') sessionId: string, @Req() req: Request) {
    return this.service.unarchiveStage(sessionId, req.userPayload!.id);
  }
}
