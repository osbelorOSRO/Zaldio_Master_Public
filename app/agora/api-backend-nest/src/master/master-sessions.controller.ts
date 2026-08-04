import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Res,
  UseGuards,
  UseInterceptors,
  Request as Req,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { TransformInterceptor } from '../core';
import { MasterSessionsService } from './master-sessions.service';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { clearPanelAuthCookie } from '../auth/panel-auth-cookie';

/** Fork de SessionsController para master. */
@ApiTags('Autenticación (master)')
@ApiBearerAuth('panel-jwt')
@Controller('api/auth')
@UseGuards(MasterPanelJwtAuthGuard)
@UseInterceptors(TransformInterceptor)
export class MasterSessionsController {
  constructor(
    private readonly service: MasterSessionsService,
    private readonly config: ConfigService,
  ) {}

  @Get('me')
  @ApiOperation({
    summary: 'Obtener usuario actual (master)',
    description: 'Devuelve los datos del usuario autenticado según su JWT.',
  })
  @ApiResponse({ status: 200, description: 'Datos del usuario' })
  @ApiResponse({ status: 401, description: 'No autenticado' })
  me(@Req() req: Request) {
    return this.service.me(req.userPayload!.id);
  }

  @Post('registrar-sesion')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Registrar sesión activa (master)',
    description: 'Registra la sesión activa del usuario con IP y user-agent.',
  })
  @ApiResponse({ status: 200, description: 'Sesión registrada' })
  registrarSesion(@Req() req: Request) {
    const ip = req.ip ?? '0.0.0.0';
    const userAgent = req.headers['user-agent'] ?? 'desconocido';
    return this.service.registrarSesion(req.userPayload!.id, ip, userAgent);
  }

  @Get('sesiones-activas')
  @ApiOperation({
    summary: 'Listar sesiones activas propias (master)',
    description: 'Devuelve las sesiones activas del usuario autenticado.',
  })
  @ApiResponse({ status: 200, description: 'Lista de sesiones' })
  sesionesActivas(@Req() req: Request) {
    return this.service.sesionesActivas(req.userPayload!.id);
  }

  @Delete('logout')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cerrar sesión (master)',
    description: 'Cierra todas las sesiones activas del usuario autenticado.',
  })
  @ApiResponse({ status: 200, description: 'Sesiones cerradas' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    clearPanelAuthCookie(
      res,
      this.config.get<string>('PANEL_AUTH_COOKIE_DOMAIN'),
    );
    return this.service.logout(req.userPayload!.id);
  }

  @Get('sesiones-activas-admin')
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('gestionar_usuarios')
  @ApiOperation({
    summary: 'Listar todas las sesiones activas (master)',
    description:
      'Admin: lista todas las sesiones activas de todos los usuarios.',
  })
  @ApiResponse({ status: 200, description: 'Lista completa de sesiones' })
  @ApiResponse({ status: 403, description: 'Sin permiso gestion_conexiones' })
  listarTodasSesionesActivas() {
    return this.service.listarTodasSesionesActivas();
  }

  @Delete('sesiones/:id')
  @HttpCode(200)
  @UseGuards(RequirePermissionGuard)
  @RequirePermission('gestionar_usuarios')
  @ApiOperation({
    summary: 'Cerrar sesión de un usuario (master)',
    description: 'Admin: cierra una sesión específica por su ID.',
  })
  @ApiResponse({ status: 200, description: 'Sesión cerrada' })
  @ApiResponse({ status: 404, description: 'Sesión no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la sesión' })
  cerrarSesionAdmin(@Param('id', ParseIntPipe) id: number) {
    return this.service.cerrarSesionAdmin(id);
  }
}
