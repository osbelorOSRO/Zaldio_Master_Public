import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { TransformInterceptor } from '../../core';
import { BaileysInternalTokenGuard } from '../../shared/guards';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { PreregistrarUsuarioDto } from './dto/preregistrar-usuario.dto';
import { UsersService } from './users.service';

@Controller('internal/master/usuarios')
@UseGuards(BaileysInternalTokenGuard)
@UseInterceptors(TransformInterceptor)
export class InternalMasterUsersController {
  constructor(private readonly service: UsersService) {}

  @Get()
  list() {
    return this.service.obtenerUsuarios();
  }

  @Post()
  @HttpCode(201)
  preregistrar(@Body() body: PreregistrarUsuarioDto) {
    return this.service.preregistrarUsuario(body.username, body.rolId, null);
  }

  @Patch(':id')
  @HttpCode(200)
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ActualizarUsuarioDto,
  ) {
    return this.service.actualizarUsuario(id, body, null);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  resetPassword(@Param('id', ParseIntPipe) id: number) {
    return this.service.adminResetPassword(id, undefined, true);
  }

  @Post(':id/reset-2fa')
  @HttpCode(200)
  reset2FA(@Param('id', ParseIntPipe) id: number) {
    return this.service.reset2FA(id, undefined, true);
  }

  @Post(':id/desbloquear')
  @HttpCode(200)
  desbloquear(@Param('id', ParseIntPipe) id: number) {
    return this.service.desbloquear(id, undefined, true);
  }

  @Post(':id/regenerar-invitacion')
  @HttpCode(200)
  regenerarInvitacion(@Param('id', ParseIntPipe) id: number) {
    return this.service.regenerarInvitacion(id, undefined, true);
  }
}
