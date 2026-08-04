import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Request } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { secureMediaMulterOptions } from '../media/media-security';
import { UserProfileService } from './user-profile.service';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { ChangeMyPasswordDto } from './dto/change-my-password.dto';
import { InitMy2faReconfigureDto } from './dto/init-my-2fa-reconfigure.dto';
import { ConfirmMy2faReconfigureDto } from './dto/confirm-my-2fa-reconfigure.dto';

@ApiTags('Perfil')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/profile')
@UseGuards(PanelJwtAuthGuard)
@UseInterceptors(TransformInterceptor)
export class UserProfileController {
  constructor(private readonly service: UserProfileService) {}

  @Patch('me')
  @ApiOperation({
    summary: 'Actualizar perfil propio',
    description:
      'Permite al usuario autenticado actualizar solo sus datos personales no privilegiados.',
  })
  @ApiResponse({ status: 200, description: 'Perfil actualizado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  async updateMe(@Req() req: Request, @Body() body: UpdateMyProfileDto) {
    return this.service.updateMe(req.userPayload!.id, body);
  }

  @Post('change-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cambiar contraseña propia',
    description:
      'Permite al usuario autenticado cambiar su contraseña validando la contraseña actual.',
  })
  @ApiResponse({ status: 200, description: 'Contraseña actualizada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiResponse({ status: 403, description: 'Contraseña actual incorrecta' })
  changePassword(@Req() req: Request, @Body() body: ChangeMyPasswordDto) {
    return this.service.changeMyPassword(req.userPayload!.id, body);
  }

  @Post('2fa/reconfigure/init')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Iniciar reconfiguración propia de 2FA',
    description:
      'Genera un nuevo secreto 2FA para el usuario autenticado validando su contraseña actual.',
  })
  @ApiResponse({ status: 200, description: 'QR/otpauth listos para escanear' })
  init2faReconfigure(
    @Req() req: Request,
    @Body() body: InitMy2faReconfigureDto,
  ) {
    return this.service.initMy2faReconfigure(req.userPayload!.id, body);
  }

  @Post('2fa/reconfigure/confirm')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Confirmar reconfiguración propia de 2FA',
    description:
      'Confirma el nuevo autenticador 2FA del usuario autenticado validando un TOTP de la nueva app.',
  })
  @ApiResponse({ status: 200, description: '2FA reconfigurado' })
  confirm2faReconfigure(
    @Req() req: Request,
    @Body() body: ConfirmMy2faReconfigureDto,
  ) {
    return this.service.confirmMy2faReconfigure(req.userPayload!.id, body);
  }

  @Get('photo')
  @ApiOperation({
    summary: 'Obtener foto de perfil',
    description:
      'Devuelve la URL de la foto de perfil del usuario autenticado.',
  })
  @ApiResponse({ status: 200, description: 'URL de la foto de perfil' })
  async getPhoto(@Req() req: Request) {
    const photoUrl = await this.service.getPhotoUrl(req.userPayload!.id);
    return { photoUrl };
  }

  @Post('photo')
  @UseInterceptors(FileInterceptor('photo', secureMediaMulterOptions))
  @ApiOperation({
    summary: 'Subir foto de perfil',
    description: 'Sube una nueva foto de perfil para el usuario autenticado.',
  })
  @ApiResponse({ status: 201, description: 'Foto subida, devuelve URL' })
  @ApiResponse({ status: 400, description: 'Archivo inválido' })
  async uploadPhoto(
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const photoUrl = await this.service.uploadPhoto(req.userPayload!.id, file);
    return { photoUrl };
  }

  @Delete('photo')
  @ApiOperation({
    summary: 'Eliminar foto de perfil',
    description: 'Elimina la foto de perfil del usuario autenticado.',
  })
  @ApiResponse({ status: 200, description: 'Foto eliminada' })
  async removePhoto(@Req() req: Request) {
    await this.service.removePhoto(req.userPayload!.id);
    return { ok: true };
  }
}
