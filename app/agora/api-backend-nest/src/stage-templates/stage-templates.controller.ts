import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { CreateStageTemplateDto } from './dto/create-stage-template.dto';
import { UpdateStageTemplateDto } from './dto/update-stage-template.dto';
import { StageTemplatesService } from './stage-templates.service';

@ApiTags('Etapas')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/stages')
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
export class StageTemplatesController {
  constructor(private readonly service: StageTemplatesService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar plantillas de etapa',
    description:
      'Obtiene todas las plantillas de conversación, opcionalmente filtradas por etapa actual.',
  })
  @ApiResponse({ status: 200, description: 'Lista de plantillas' })
  @ApiQuery({
    name: 'stageActual',
    type: String,
    required: false,
    description: 'Filtrar por nombre de etapa',
  })
  findAll(@Query('stageActual') stageActual?: string) {
    return this.service.findAll(stageActual);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Obtener plantilla por ID',
    description: 'Devuelve una plantilla de etapa específica.',
  })
  @ApiResponse({ status: 200, description: 'Plantilla encontrada' })
  @ApiResponse({ status: 404, description: 'Plantilla no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la plantilla' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Post()
  @ApiOperation({
    summary: 'Crear plantilla de etapa',
    description: 'Crea una nueva plantilla de conversación por etapa.',
  })
  @ApiResponse({ status: 201, description: 'Plantilla creada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  create(@Body() dto: CreateStageTemplateDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar plantilla',
    description: 'Actualiza los datos de una plantilla de etapa.',
  })
  @ApiResponse({ status: 200, description: 'Plantilla actualizada' })
  @ApiResponse({ status: 404, description: 'Plantilla no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la plantilla' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStageTemplateDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Eliminar plantilla',
    description: 'Elimina una plantilla de etapa.',
  })
  @ApiResponse({ status: 200, description: 'Plantilla eliminada' })
  @ApiResponse({ status: 404, description: 'Plantilla no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la plantilla' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
