import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { TransformInterceptor } from '../core';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { CreateCatalogDto } from './dto/create-catalog.dto';
import { UpdateCatalogDto } from './dto/update-catalog.dto';
import { CreatePriceLevelDto } from './dto/create-price-level.dto';
import { UpdatePriceLevelDto } from './dto/update-price-level.dto';
import { BulkImportSaleDto } from './dto/bulk-import-sale.dto';
import { CreateSaleDto } from './dto/create-sale.dto';
import { UpdateSaleDto } from './dto/update-sale.dto';
import { SalesCatalogService } from './sales-catalog.service';
import { SalesPriceLevelService } from './sales-price-level.service';
import { SalesService } from './sales.service';

@ApiTags('Ventas')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/sales')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('operacion_comercial')
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class SalesRecordController {
  constructor(
    private readonly catalogService: SalesCatalogService,
    private readonly priceLevelService: SalesPriceLevelService,
    private readonly salesService: SalesService,
  ) {}

  // ─── Catálogo de ofertas ─────────────────────────────────────────────────

  @Get('catalog')
  @ApiOperation({
    summary: 'Listar catálogo de ofertas',
    description:
      'Obtiene todas las ofertas disponibles en el catálogo de ventas.',
  })
  @ApiResponse({ status: 200, description: 'Lista del catálogo de ofertas' })
  listCatalog() {
    return this.catalogService.listCatalog();
  }

  @Post('catalog')
  @ApiOperation({
    summary: 'Crear oferta en catálogo',
    description: 'Agrega una nueva oferta al catálogo de ventas.',
  })
  @ApiResponse({ status: 201, description: 'Oferta creada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  createCatalog(@Body() dto: CreateCatalogDto) {
    return this.catalogService.createCatalog(dto);
  }

  @Patch('catalog/:id')
  @ApiOperation({
    summary: 'Actualizar oferta del catálogo',
    description: 'Actualiza los datos de una oferta existente en el catálogo.',
  })
  @ApiResponse({ status: 200, description: 'Oferta actualizada' })
  @ApiResponse({ status: 404, description: 'Oferta no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la oferta' })
  updateCatalog(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCatalogDto,
  ) {
    return this.catalogService.updateCatalog(id, dto);
  }

  @Delete('catalog/:id')
  @ApiOperation({
    summary: 'Eliminar oferta del catálogo',
    description: 'Elimina una oferta del catálogo de ventas.',
  })
  @ApiResponse({ status: 200, description: 'Oferta eliminada' })
  @ApiResponse({ status: 404, description: 'Oferta no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la oferta' })
  deleteCatalog(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.deleteCatalog(id);
  }

  // ─── Matriz de precios ───────────────────────────────────────────────────

  @Get('price-matrix')
  @ApiOperation({
    summary: 'Listar matriz de precios',
    description: 'Obtiene todos los niveles de precio configurados.',
  })
  @ApiResponse({ status: 200, description: 'Matriz de precios' })
  listPriceMatrix() {
    return this.priceLevelService.listPriceMatrix();
  }

  @Post('price-matrix')
  @ApiOperation({
    summary: 'Crear nivel de precio',
    description: 'Agrega un nuevo nivel de precio a la matriz.',
  })
  @ApiResponse({ status: 201, description: 'Nivel de precio creado' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  createPriceLevel(@Body() dto: CreatePriceLevelDto) {
    return this.priceLevelService.createPriceLevel(dto);
  }

  @Patch('price-matrix/:id')
  @ApiOperation({
    summary: 'Actualizar nivel de precio',
    description: 'Actualiza un nivel de precio existente en la matriz.',
  })
  @ApiResponse({ status: 200, description: 'Nivel de precio actualizado' })
  @ApiResponse({ status: 404, description: 'Nivel de precio no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del nivel de precio' })
  updatePriceLevel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePriceLevelDto,
  ) {
    return this.priceLevelService.updatePriceLevel(id, dto);
  }

  @Delete('price-matrix/:id')
  @ApiOperation({
    summary: 'Eliminar nivel de precio',
    description: 'Elimina un nivel de precio de la matriz.',
  })
  @ApiResponse({ status: 200, description: 'Nivel de precio eliminado' })
  @ApiResponse({ status: 404, description: 'Nivel de precio no encontrado' })
  @ApiParam({ name: 'id', type: Number, description: 'ID del nivel de precio' })
  deletePriceLevel(@Param('id', ParseIntPipe) id: number) {
    return this.priceLevelService.deletePriceLevel(id);
  }

  // ─── Puntos mensuales ────────────────────────────────────────────────────

  @Get('monthly-points')
  @ApiOperation({
    summary: 'Listar puntos mensuales',
    description:
      'Obtiene el resumen de puntos mensuales agrupados por año/mes.',
  })
  @ApiResponse({ status: 200, description: 'Lista de puntos mensuales' })
  listMonthlyPoints() {
    return this.salesService.listMonthlyPoints();
  }

  @Get('monthly-points/:year/:month')
  @ApiOperation({
    summary: 'Obtener puntos de un mes específico',
    description:
      'Devuelve el detalle de puntos para un año y mes determinados.',
  })
  @ApiResponse({ status: 200, description: 'Detalle de puntos del mes' })
  @ApiResponse({ status: 404, description: 'No hay datos para ese período' })
  @ApiParam({ name: 'year', type: Number, description: 'Año' })
  @ApiParam({ name: 'month', type: Number, description: 'Mes (1-12)' })
  getMonthlyPoints(
    @Param('year', ParseIntPipe) year: number,
    @Param('month', ParseIntPipe) month: number,
  ) {
    return this.salesService.getMonthlyPoints(year, month);
  }

  // ─── Ventas ──────────────────────────────────────────────────────────────

  @Get('leads-search')
  @ApiOperation({
    summary: 'Buscar leads ganados',
    description:
      'Busca leads con result=GANADO por RUT, nombre o teléfono, para vincular con una venta nueva.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de leads ganados que matchean',
  })
  @ApiQuery({
    name: 'q',
    type: String,
    required: true,
    description:
      'Término de búsqueda (RUT, nombre o teléfono, mínimo 2 caracteres)',
  })
  searchWonLeads(@Query('q') q?: string) {
    return this.salesService.searchWonLeads(q);
  }

  @Patch('leads/:sessionId/close')
  @ApiOperation({
    summary: 'Cerrar lead ganado',
    description:
      'Marca un lead ganado como cerrado. Una vez cerrado no puede vincularse a nuevas ventas.',
  })
  @ApiParam({
    name: 'sessionId',
    type: String,
    description: 'session_id del lead',
  })
  @ApiResponse({ status: 200, description: 'Lead cerrado correctamente' })
  @ApiResponse({ status: 404, description: 'Lead no encontrado' })
  @ApiResponse({ status: 409, description: 'Lead ya cerrado o no es GANADO' })
  closeLead(@Param('sessionId') sessionId: string) {
    return this.salesService.closeLead(sessionId);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar ventas',
    description:
      'Lista las ventas registradas con filtros opcionales por año y mes.',
  })
  @ApiResponse({ status: 200, description: 'Lista de ventas' })
  @ApiQuery({
    name: 'year',
    type: Number,
    required: false,
    description: 'Filtrar por año',
  })
  @ApiQuery({
    name: 'month',
    type: Number,
    required: false,
    description: 'Filtrar por mes (1-12)',
  })
  listSales(@Query('year') year?: number, @Query('month') month?: number) {
    return this.salesService.listSales(year, month);
  }

  @Post('bulk')
  @ApiOperation({
    summary: 'Importar ventas masivas',
    description: 'Importa múltiples registros de ventas en una sola operación.',
  })
  @ApiResponse({ status: 201, description: 'Ventas importadas' })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos en uno o más registros',
  })
  bulkImportSales(@Body() dto: BulkImportSaleDto, @Req() req: Request) {
    return this.salesService.bulkImportSales(
      dto.records,
      req.userPayload?.id ?? null,
    );
  }

  @Post()
  @ApiOperation({
    summary: 'Crear venta',
    description: 'Registra una nueva venta individual.',
  })
  @ApiResponse({ status: 201, description: 'Venta creada' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  createSale(@Body() dto: CreateSaleDto, @Req() req: Request) {
    return this.salesService.createSale(dto, req.userPayload?.id ?? null);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar venta',
    description: 'Actualiza los datos de una venta existente.',
  })
  @ApiResponse({ status: 200, description: 'Venta actualizada' })
  @ApiResponse({ status: 404, description: 'Venta no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la venta' })
  updateSale(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSaleDto,
  ) {
    return this.salesService.updateSale(id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Eliminar venta',
    description: 'Elimina una venta del registro.',
  })
  @ApiResponse({ status: 200, description: 'Venta eliminada' })
  @ApiResponse({ status: 404, description: 'Venta no encontrada' })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la venta' })
  deleteSale(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.deleteSale(id);
  }
}
