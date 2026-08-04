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
import { TransformInterceptor } from '../../core';
import { RolesService } from './roles.service';
import { PanelJwtAuthGuard } from '../../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../guards';
import { RequirePermission } from '../decorators/permission.decorator';
import { CreateRolDto } from './dto/create-rol.dto';

@ApiTags('Roles')
@ApiBearerAuth('panel-jwt')
@Controller('api/roles')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@UseInterceptors(TransformInterceptor)
@RequirePermission('administracion')
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar roles',
    description:
      'Obtiene todos los roles del sistema con sus permisos asociados.',
  })
  @ApiResponse({ status: 200, description: 'Lista de roles' })
  obtenerRoles() {
    return this.service.obtenerRoles();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Obtener rol por ID',
    description: 'Devuelve un rol específico con sus permisos.',
  })
  @ApiResponse({ status: 200, description: 'Rol encontrado' })
  @ApiResponse({ status: 404, description: 'Rol no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del rol' })
  obtenerRolPorId(@Param('id', ParseIntPipe) id: number) {
    return this.service.obtenerRolPorId(id);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Crear rol',
    description: 'Crea un nuevo rol con nombre y lista de permisos.',
  })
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
  @ApiOperation({
    summary: 'Actualizar rol',
    description: 'Actualiza el nombre y permisos de un rol existente.',
  })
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
