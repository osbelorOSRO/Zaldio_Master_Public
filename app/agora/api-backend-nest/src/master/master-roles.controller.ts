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
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
  UseInterceptors,
  Request as Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { TransformInterceptor } from '../core';
import { MasterRolesService } from './master-roles.service';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { CreateRolDto } from '../accesos/roles/dto';

/** Fork de RolesController para master. */
@ApiTags('Roles (master)')
@ApiBearerAuth('panel-jwt')
@Controller('api/roles')
@UseGuards(MasterPanelJwtAuthGuard, RequirePermissionGuard)
@UseInterceptors(TransformInterceptor)
@RequirePermission('editar_configuracion')
export class MasterRolesController {
  constructor(private readonly service: MasterRolesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar roles (master)' })
  @ApiResponse({ status: 200, description: 'Lista de roles' })
  obtenerRoles() {
    return this.service.obtenerRoles();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener rol por ID (master)' })
  @ApiResponse({ status: 200, description: 'Rol encontrado' })
  @ApiResponse({ status: 404, description: 'Rol no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del rol' })
  obtenerRolPorId(@Param('id', ParseIntPipe) id: number) {
    return this.service.obtenerRolPorId(id);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Crear rol (master)' })
  @ApiResponse({ status: 201, description: 'Rol creado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  crearRol(@Body() body: CreateRolDto, @Req() req: Request) {
    return this.service.crearRol(
      body.nombre,
      body.permisos,
      req.userPayload?.id,
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualizar rol (master)' })
  @ApiResponse({ status: 200, description: 'Rol actualizado' })
  @ApiResponse({ status: 404, description: 'Rol no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del rol' })
  actualizarRol(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: CreateRolDto,
    @Req() req: Request,
  ) {
    return this.service.actualizarRol(
      id,
      body.nombre,
      body.permisos,
      req.userPayload?.id,
    );
  }
}
