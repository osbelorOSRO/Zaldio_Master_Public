import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { Controller, Get, UseGuards, UseInterceptors } from '@nestjs/common';
import { TransformInterceptor } from '../../core';
import { PermissionsService } from './permissions.service';
import { PanelJwtAuthGuard } from '../../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../guards';
import { RequirePermission } from '../decorators/permission.decorator';

@ApiTags('Permisos')
@ApiBearerAuth('panel-jwt')
@Controller('api/permisos')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@UseInterceptors(TransformInterceptor)
@RequirePermission('administracion')
export class PermissionsController {
  constructor(private readonly service: PermissionsService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar permisos',
    description: 'Obtiene todos los permisos disponibles en el sistema.',
  })
  @ApiResponse({ status: 200, description: 'Lista de permisos' })
  obtenerPermisos() {
    return this.service.obtenerPermisos();
  }
}
