import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { integration_type } from '@prisma/client';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { TransformInterceptor } from '../core';
import { IntegrationConfigService } from './integration-config.service';
import { UpdateIntegrationConfigDto } from './dto/update-integration-config.dto';

@ApiTags('Integraciones')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/integration-config')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('integraciones')
@UseInterceptors(TransformInterceptor)
export class IntegrationConfigController {
  constructor(private readonly service: IntegrationConfigService) {}

  @Get()
  @ApiOperation({ summary: 'Listar config de todas las integraciones' })
  listAll() {
    return this.service.listConfigs();
  }

  @Get(':type')
  @ApiOperation({ summary: 'Obtener config de una integración' })
  getOne(@Param('type') type: integration_type) {
    return this.service.getConfig(type);
  }

  @Patch(':type')
  @ApiOperation({ summary: 'Actualizar config de una integración' })
  update(
    @Param('type') type: integration_type,
    @Body() dto: UpdateIntegrationConfigDto,
  ) {
    return this.service.updateConfig(type, dto);
  }
}
