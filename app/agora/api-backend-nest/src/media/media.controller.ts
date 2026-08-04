import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  ParseIntPipe,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  Body,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { MediaService } from './media.service';
import {
  secureMediaMulterOptions,
  galeriaOfertasMulterOptions,
} from './media-security';
import { N8nAuthGuard, BaileysInternalTokenGuard } from '../shared/guards';

@ApiTags('Media')
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('guardar')
  @UseGuards(BaileysInternalTokenGuard)
  @UseInterceptors(FileInterceptor('archivo', secureMediaMulterOptions))
  @ApiOperation({
    summary: 'Guardar archivo multimedia',
    description:
      'Endpoint interno de Baileys para guardar y procesar archivos multimedia entrantes.',
  })
  @ApiResponse({ status: 201, description: 'Archivo procesado' })
  @ApiResponse({
    status: 400,
    description: 'Archivo inválido o tipo no soportado',
  })
  async guardarArchivo(
    @UploadedFile() archivo: Express.Multer.File,
    @Body('actorId') actorId: string,
    @Body('tipo') tipo: string,
  ) {
    return this.mediaService.procesarArchivo(archivo, actorId, tipo);
  }

  @Post('upload-tts')
  @UseGuards(N8nAuthGuard)
  @UseInterceptors(FileInterceptor('file', secureMediaMulterOptions))
  @ApiOperation({
    summary: 'Subir archivo TTS',
    description:
      'Endpoint para n8n que sube un archivo de texto-a-voz generado.',
  })
  @ApiResponse({ status: 201, description: 'TTS procesado' })
  @ApiResponse({ status: 400, description: 'Archivo no recibido' })
  async uploadTts(@UploadedFile() archivo: Express.Multer.File) {
    if (!archivo) throw new BadRequestException('Archivo no recibido');

    return this.mediaService.procesarTts(archivo);
  }

  // ── Galería de imágenes de ofertas ────────────────────────────────────────

  @Get('galeria-ofertas')
  @ApiBearerAuth('panel-jwt')
  @UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
  @RequirePermission('integraciones')
  @UseInterceptors(TransformInterceptor)
  @ApiOperation({
    summary: 'Listar galería de ofertas',
    description: 'Obtiene todas las imágenes subidas a la galería de ofertas.',
  })
  @ApiResponse({ status: 200, description: 'Lista de imágenes de la galería' })
  async listarGaleria() {
    return this.mediaService.listarGaleria();
  }

  @Post('galeria-ofertas')
  @ApiBearerAuth('panel-jwt')
  @UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
  @RequirePermission('integraciones')
  @UseInterceptors(
    FilesInterceptor('files', 10, galeriaOfertasMulterOptions),
    TransformInterceptor,
  )
  @ApiOperation({
    summary: 'Subir imágenes a galería',
    description: 'Sube hasta 10 imágenes a la galería de ofertas.',
  })
  @ApiResponse({ status: 201, description: 'Imágenes subidas' })
  @ApiResponse({ status: 400, description: 'Sin archivos recibidos' })
  async subirGaleria(@UploadedFiles() archivos: Express.Multer.File[]) {
    if (!archivos?.length)
      throw new BadRequestException('Sin archivos recibidos');
    return this.mediaService.subirGaleria(archivos);
  }

  @Delete('galeria-ofertas/:id')
  @ApiBearerAuth('panel-jwt')
  @UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
  @RequirePermission('integraciones')
  @UseInterceptors(TransformInterceptor)
  @ApiOperation({
    summary: 'Eliminar imagen de galería',
    description: 'Elimina una imagen de la galería de ofertas por su ID.',
  })
  @ApiResponse({ status: 200, description: 'Imagen eliminada' })
  @ApiResponse({ status: 404, description: 'Imagen no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la imagen' })
  async eliminarGaleria(@Param('id', ParseIntPipe) id: number) {
    return this.mediaService.eliminarGaleria(id);
  }
}
