// nestjs-doctor-ignore-file security/require-guards-on-endpoints -- endpoints públicos por diseño (login, registro con token de invitación, reset con token de recuperación, 2FA con password/bypassToken); no hay guard global (APP_GUARD) ni decorador @Public() en el proyecto, la autenticación de estos endpoints es su propio body, no un JWT previo
import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Request as Req } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { AccessAuthService } from './access-auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterUserDto } from './dto/register-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Setup2FAInitDto } from './dto/setup-2fa-init.dto';
import { Setup2FAConfirmDto } from './dto/setup-2fa-confirm.dto';
import { setPanelAuthCookie } from '../../auth/panel-auth-cookie';

@ApiTags('Autenticación')
@Controller('api/auth')
export class AccessAuthController {
  constructor(
    private readonly service: AccessAuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Iniciar sesión',
    description:
      'Autentica un usuario con username, password y token 2FA opcional. Setea la sesión como cookie httpOnly (agora_panel_token) y devuelve información del usuario. El JWT NO se expone en el body.',
  })
  @ApiResponse({
    status: 200,
    description: 'Login exitoso; setea cookie httpOnly de sesión',
  })
  @ApiResponse({ status: 401, description: 'Credenciales inválidas' })
  async login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = req.ip ?? '0.0.0.0';
    const userAgent = req.headers['user-agent'] ?? 'desconocido';
    // El JWT viaja solo por la cookie httpOnly; NO se expone en el body de la respuesta.
    const { token, ...publicResult } = await this.service.login(
      body.username,
      body.password,
      body.token_2fa,
      ip,
      userAgent,
    );
    setPanelAuthCookie(
      res,
      token,
      this.config.get<string>('NODE_ENV'),
      this.config.get<string>('PANEL_AUTH_COOKIE_DOMAIN'),
    );
    return publicResult;
  }

  @Post('registrar-usuario')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Registrar usuario',
    description: 'Registra un nuevo usuario usando un token de invitación.',
  })
  @ApiResponse({ status: 201, description: 'Usuario registrado exitosamente' })
  @ApiResponse({
    status: 400,
    description: 'Token inválido o datos incorrectos',
  })
  registrarUsuario(@Body() body: RegisterUserDto) {
    return this.service.registrarUsuario(
      body.username,
      body.invitationToken,
      body.password,
      body.confirmarPassword,
    );
  }

  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Restablecer contraseña',
    description: 'Restablece la contraseña usando un token de recuperación.',
  })
  @ApiResponse({ status: 200, description: 'Contraseña restablecida' })
  @ApiResponse({ status: 400, description: 'Token inválido o expirado' })
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.service.resetPassword(
      body.username,
      body.resetToken,
      body.newPassword,
      body.confirmarPassword,
    );
  }

  @Post('setup-2fa/init')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Iniciar setup 2FA',
    description:
      'Inicia la configuración de autenticación de dos factores. Devuelve un secreto y QR.',
  })
  @ApiResponse({ status: 200, description: 'Secret y QR generados' })
  @ApiResponse({ status: 400, description: 'Credenciales incorrectas' })
  setup2FAInit(@Body() body: Setup2FAInitDto) {
    return this.service.setup2FAInit(
      body.username,
      body.password,
      body.bypassToken,
    );
  }

  @Post('setup-2fa/confirmar')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Confirmar setup 2FA',
    description: 'Confirma la configuración de 2FA validando un código TOTP.',
  })
  @ApiResponse({ status: 200, description: '2FA configurado exitosamente' })
  @ApiResponse({ status: 400, description: 'Código TOTP inválido' })
  setup2FAConfirmar(@Body() body: Setup2FAConfirmDto) {
    return this.service.setup2FAConfirmar(
      body.username,
      body.bypassToken,
      body.totpCode,
    );
  }
}
