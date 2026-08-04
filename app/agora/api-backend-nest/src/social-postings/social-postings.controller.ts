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
import { CreatePosteoDto } from './dto/create-posteo.dto';
import { UpdatePosteoDto } from './dto/update-posteo.dto';
import { SocialPostingsService } from './social-postings.service';

@ApiTags('Social Postings')
@ApiBearerAuth('panel-jwt')
@Controller('social-postings')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('integraciones')
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class SocialPostingsController {
  constructor(private readonly service: SocialPostingsService) {}

  @Get('calendario')
  @ApiOperation({
    summary: 'Obtener calendario de posteos',
    description: 'Obtiene los posteos programados para un mes específico.',
  })
  @ApiResponse({ status: 200, description: 'Calendario de posteos' })
  @ApiQuery({
    name: 'mes',
    type: String,
    required: false,
    description: 'Mes en formato YYYY-MM. Por defecto el mes actual.',
  })
  getCalendario(@Query('mes') mes: string) {
    const mesParam = mes ?? new Date().toISOString().slice(0, 7);
    return this.service.getCalendario(mesParam);
  }

  @Post()
  @ApiOperation({
    summary: 'Crear posteo',
    description: 'Crea un nuevo posteo programado para redes sociales.',
  })
  @ApiResponse({ status: 201, description: 'Posteo creado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  create(@Body() dto: CreatePosteoDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar posteo',
    description: 'Actualiza los datos de un posteo programado.',
  })
  @ApiResponse({ status: 200, description: 'Posteo actualizado' })
  @ApiResponse({ status: 404, description: 'Posteo no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del posteo' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePosteoDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Eliminar posteo',
    description: 'Elimina un posteo programado.',
  })
  @ApiResponse({ status: 200, description: 'Posteo eliminado' })
  @ApiResponse({ status: 404, description: 'Posteo no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del posteo' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
