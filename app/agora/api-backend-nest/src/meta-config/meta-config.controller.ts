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
  Patch,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { UpdateMetaConfigDto } from './dto/update-meta-config.dto';
import { MetaConfigService } from './meta-config.service';

@ApiTags('Configuración Meta')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/meta-settings')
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
export class MetaConfigController {
  constructor(private readonly service: MetaConfigService) {}

  @Get()
  @ApiOperation({
    summary: 'Obtener configuración Meta',
    description:
      'Devuelve la configuración actual de la integración Meta (WhatsApp/Instagram).',
  })
  @ApiResponse({ status: 200, description: 'Configuración Meta' })
  get() {
    return this.service.get();
  }

  @Get('reveal/:field')
  @ApiOperation({
    summary: 'Revelar campo secreto Meta',
    description:
      'Revela el valor de un campo sensible de la configuración Meta.',
  })
  @ApiResponse({ status: 200, description: 'Valor del campo' })
  @ApiResponse({ status: 404, description: 'Campo no encontrado' })
  @ApiParam({
    name: 'field',
    type: String,
    description: 'Nombre del campo a revelar',
  })
  async reveal(@Param('field') field: string) {
    const value = await this.service.reveal(field);
    return { value };
  }

  @Patch()
  @ApiOperation({
    summary: 'Actualizar configuración Meta',
    description: 'Actualiza la configuración de la integración Meta.',
  })
  @ApiResponse({ status: 200, description: 'Configuración actualizada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  update(@Body() dto: UpdateMetaConfigDto) {
    return this.service.upsert(dto);
  }
}
