import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import {
  Controller,
  Get,
  Inject,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import {
  IMinioGateway,
  MINIO_GATEWAY,
} from '../minio/interfaces/minio-gateway.interface';

const STICKERS_BUCKET = 'stickers';

@ApiTags('Media')
@ApiBearerAuth('panel-jwt')
@UseGuards(PanelJwtAuthGuard)
@UseInterceptors(TransformInterceptor)
@Controller('stickers')
export class StickersController {
  constructor(@Inject(MINIO_GATEWAY) private readonly minio: IMinioGateway) {}

  @Get()
  @ApiOperation({ summary: 'Listar stickers disponibles' })
  @ApiResponse({ status: 200, description: 'Lista de stickers' })
  async listar() {
    return this.minio.listBucketFiles(STICKERS_BUCKET);
  }
}
