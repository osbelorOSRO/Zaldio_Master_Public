import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import {
  Controller,
  Delete,
  Get,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Request } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { TransformInterceptor } from '../core';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { secureMediaMulterOptions } from '../media/media-security';
import { MasterUserProfileService } from './master-user-profile.service';

/** Fork de UserProfileController para master. */
@ApiTags('Perfil (master)')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/profile')
@UseGuards(MasterPanelJwtAuthGuard)
@UseInterceptors(TransformInterceptor)
export class MasterUserProfileController {
  constructor(private readonly service: MasterUserProfileService) {}

  @Get('photo')
  @ApiOperation({
    summary: 'Obtener foto de perfil (master)',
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
    summary: 'Subir foto de perfil (master)',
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
    summary: 'Eliminar foto de perfil (master)',
    description: 'Elimina la foto de perfil del usuario autenticado.',
  })
  @ApiResponse({ status: 200, description: 'Foto eliminada' })
  async removePhoto(@Req() req: Request) {
    await this.service.removePhoto(req.userPayload!.id);
    return { ok: true };
  }
}
