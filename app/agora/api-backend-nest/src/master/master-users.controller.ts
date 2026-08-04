import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
  Request as Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { TransformInterceptor } from '../core';
import { MasterUsersService } from './master-users.service';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import {
  PreregistrarUsuarioDto,
  ActualizarUsuarioDto,
} from '../accesos/users/dto';

/** Fork de UsersController para master. Sin rutas de phone-access (concepto de WhatsApp de tenant). */
@ApiTags('Usuarios (master)')
@ApiBearerAuth('panel-jwt')
@Controller('api/auth')
@UseGuards(MasterPanelJwtAuthGuard, RequirePermissionGuard)
@UseInterceptors(TransformInterceptor)
@RequirePermission('gestionar_usuarios')
export class MasterUsersController {
  constructor(private readonly service: MasterUsersService) {}

  @Post('preregistrar-usuario')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Prerregistrar usuario (master)',
    description:
      'Crea un preregistro de usuario con username y rol. Genera un token de invitación.',
  })
  @ApiResponse({
    status: 201,
    description: 'Prerregistro creado, devuelve token de invitación',
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  preregistrarUsuario(
    @Body() body: PreregistrarUsuarioDto,
    @Req() req: Request,
  ) {
    return this.service.preregistrarUsuario(
      body.username,
      body.rolId,
      req.userPayload?.id ?? null,
    );
  }

  @Get('usuarios')
  @ApiOperation({
    summary: 'Listar usuarios (master)',
    description: 'Obtiene todos los usuarios registrados en master.',
  })
  @ApiResponse({ status: 200, description: 'Lista de usuarios' })
  obtenerUsuarios() {
    return this.service.obtenerUsuarios();
  }

  @Patch('usuarios/:id')
  @ApiOperation({
    summary: 'Actualizar usuario (master)',
    description: 'Actualiza los datos de un usuario.',
  })
  @ApiResponse({ status: 200, description: 'Usuario actualizado' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del usuario' })
  actualizarUsuario(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ActualizarUsuarioDto,
    @Req() req: Request,
  ) {
    return this.service.actualizarUsuario(
      id,
      body,
      req.userPayload?.id ?? null,
    );
  }

  @Post('usuarios/:id/reset-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Resetear contraseña (admin, master)',
    description: 'Admin: resetea la contraseña de un usuario.',
  })
  @ApiResponse({ status: 200, description: 'Contraseña reseteada' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del usuario' })
  adminResetPassword(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
  ) {
    return this.service.adminResetPassword(id, req.userPayload?.id);
  }

  @Post('usuarios/:id/reset-2fa')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Resetear 2FA (admin, master)',
    description: 'Admin: resetea la configuración de 2FA de un usuario.',
  })
  @ApiResponse({ status: 200, description: '2FA reseteado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del usuario' })
  reset2FA(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.service.reset2FA(id, req.userPayload?.id);
  }

  @Post('usuarios/:id/desbloquear')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Desbloquear usuario (master)',
    description: 'Admin: desbloquea un usuario bloqueado.',
  })
  @ApiResponse({ status: 200, description: 'Usuario desbloqueado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del usuario' })
  desbloquear(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.service.desbloquear(id, req.userPayload?.id);
  }

  @Post('usuarios/:id/regenerar-invitacion')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Regenerar invitación (master)',
    description:
      'Admin: regenera el token de invitación de un usuario preregistrado.',
  })
  @ApiResponse({ status: 200, description: 'Token regenerado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del usuario' })
  regenerarInvitacion(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
  ) {
    return this.service.regenerarInvitacion(id, req.userPayload?.id);
  }

  @Delete('usuarios/:id/preregistro')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancelar preregistro (master)',
    description: 'Admin: cancela el preregistro de un usuario.',
  })
  @ApiResponse({ status: 200, description: 'Prerregistro cancelado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del usuario' })
  cancelarPreregistro(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
  ) {
    return this.service.cancelarPreregistro(id, req.userPayload?.id);
  }
}
