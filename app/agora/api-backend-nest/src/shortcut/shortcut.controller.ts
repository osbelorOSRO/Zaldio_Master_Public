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
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { CreateShortcutDto } from './dto/create-shortcut.dto';
import { UpdateShortcutDto } from './dto/update-shortcut.dto';
import { ShortcutService } from './shortcut.service';

@ApiTags('Respuestas Rápidas')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/shortcuts')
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
export class ShortcutController {
  constructor(private readonly service: ShortcutService) {}

  @Post()
  @ApiOperation({
    summary: 'Crear respuesta rápida',
    description: 'Crea una nueva respuesta rápida.',
  })
  @ApiResponse({ status: 201, description: 'Respuesta creada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  create(@Body() dto: CreateShortcutDto) {
    return this.service.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar respuestas rápidas',
    description: 'Obtiene todas las respuestas rápidas disponibles.',
  })
  @ApiResponse({ status: 200, description: 'Lista de respuestas rápidas' })
  findAll() {
    return this.service.findAll();
  }

  @Get(':uuid')
  @ApiOperation({
    summary: 'Obtener respuesta rápida',
    description: 'Devuelve una respuesta rápida por su UUID.',
  })
  @ApiResponse({ status: 200, description: 'Respuesta rápida encontrada' })
  @ApiResponse({ status: 404, description: 'Respuesta no encontrada' })
  @ApiParam({
    name: 'uuid',
    type: String,
    description: 'UUID de la respuesta rápida',
  })
  findOne(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.service.findOne(uuid);
  }

  @Put(':uuid')
  @ApiOperation({
    summary: 'Actualizar respuesta rápida',
    description: 'Actualiza los datos de una respuesta rápida.',
  })
  @ApiResponse({ status: 200, description: 'Respuesta actualizada' })
  @ApiResponse({ status: 404, description: 'Respuesta no encontrada' })
  @ApiParam({
    name: 'uuid',
    type: String,
    description: 'UUID de la respuesta rápida',
  })
  update(
    @Param('uuid', ParseUUIDPipe) uuid: string,
    @Body() dto: UpdateShortcutDto,
  ) {
    return this.service.update(uuid, dto);
  }

  @Delete(':uuid')
  @ApiOperation({
    summary: 'Eliminar respuesta rápida',
    description: 'Elimina una respuesta rápida.',
  })
  @ApiResponse({ status: 200, description: 'Respuesta eliminada' })
  @ApiResponse({ status: 404, description: 'Respuesta no encontrada' })
  @ApiParam({
    name: 'uuid',
    type: String,
    description: 'UUID de la respuesta rápida',
  })
  remove(@Param('uuid', ParseUUIDPipe) uuid: string) {
    return this.service.remove(uuid);
  }
}
