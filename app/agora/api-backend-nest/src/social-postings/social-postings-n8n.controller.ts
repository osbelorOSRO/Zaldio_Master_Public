import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { N8nAuthGuard } from '../shared/guards';
import { N8nResultadoDto } from './dto/n8n-resultado.dto';
import { SocialPostingsService } from './social-postings.service';

@ApiTags('Social Postings N8N')
@Controller('social-postings/n8n')
@UseGuards(N8nAuthGuard)
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class SocialPostingsN8nController {
  constructor(private readonly service: SocialPostingsService) {}

  @Get('pendientes-hoy')
  @ApiOperation({
    summary: 'Posteos pendientes hoy (n8n)',
    description:
      'Obtiene los posteos programados para hoy que n8n debe procesar.',
  })
  @ApiResponse({ status: 200, description: 'Lista de posteos pendientes' })
  getPendientesHoy() {
    return this.service.getPendientesHoy();
  }

  @Patch(':id/resultado')
  @ApiOperation({
    summary: 'Registrar resultado de posteo (n8n)',
    description:
      'Registra el resultado de la publicación de un posteo procesado por n8n.',
  })
  @ApiResponse({ status: 200, description: 'Resultado registrado' })
  @ApiResponse({ status: 404, description: 'Posteo no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del posteo' })
  registrarResultado(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: N8nResultadoDto,
  ) {
    return this.service.registrarResultado(id, dto);
  }
}
