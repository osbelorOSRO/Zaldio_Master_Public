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
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { CreateOfferDto } from './dto/create-offer.dto';
import { UpdateOfferDto } from './dto/update-offer.dto';
import { OffersService } from './offers.service';

@ApiTags('Ofertas')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/offers')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('configuracion_comercial')
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class OffersController {
  constructor(private readonly service: OffersService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar ofertas',
    description: 'Obtiene todas las ofertas comerciales disponibles.',
  })
  @ApiResponse({ status: 200, description: 'Lista de ofertas' })
  findAll() {
    return this.service.findAll();
  }

  @Get(':codigo')
  @ApiOperation({
    summary: 'Obtener oferta por código',
    description: 'Devuelve una oferta por su código único.',
  })
  @ApiResponse({ status: 200, description: 'Oferta encontrada' })
  @ApiResponse({ status: 404, description: 'Oferta no encontrada' })
  @ApiParam({
    name: 'codigo',
    type: String,
    description: 'Código único de la oferta',
  })
  findOne(@Param('codigo') codigo: string) {
    return this.service.findOne(codigo);
  }

  @Post()
  @ApiOperation({
    summary: 'Crear oferta',
    description: 'Crea una nueva oferta comercial.',
  })
  @ApiResponse({ status: 201, description: 'Oferta creada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  create(@Body() dto: CreateOfferDto) {
    return this.service.create(dto);
  }

  @Patch(':codigo')
  @ApiOperation({
    summary: 'Actualizar oferta',
    description: 'Actualiza los datos de una oferta existente.',
  })
  @ApiResponse({ status: 200, description: 'Oferta actualizada' })
  @ApiResponse({ status: 404, description: 'Oferta no encontrada' })
  @ApiParam({
    name: 'codigo',
    type: String,
    description: 'Código único de la oferta',
  })
  update(@Param('codigo') codigo: string, @Body() dto: UpdateOfferDto) {
    return this.service.update(codigo, dto);
  }

  @Delete(':codigo')
  @ApiOperation({
    summary: 'Eliminar oferta',
    description: 'Elimina una oferta por su código.',
  })
  @ApiResponse({ status: 200, description: 'Oferta eliminada' })
  @ApiResponse({ status: 404, description: 'Oferta no encontrada' })
  @ApiParam({
    name: 'codigo',
    type: String,
    description: 'Código único de la oferta',
  })
  remove(@Param('codigo') codigo: string) {
    return this.service.remove(codigo);
  }
}
