import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiQuery,
} from '@nestjs/swagger';
import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ReportsService } from './reports.service';
import { PanelJwtAuthGuard } from '../../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../guards';
import { RequirePermission } from '../decorators/permission.decorator';

@ApiTags('Reportes')
@ApiBearerAuth('panel-jwt')
@Controller('api/reportes')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('metricas_supervision')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  private send(
    result: ReturnType<ReportsService['formatResponse']>,
    res: Response,
  ) {
    if (result.headers) {
      Object.entries(result.headers).forEach(([k, v]) => res.setHeader(k, v));
      res.status(200).send(result.body);
    } else {
      res.json(result.body);
    }
  }

  @Get()
  @ApiOperation({
    summary: 'Catálogo de reportes',
    description: 'Devuelve el catálogo con todos los reportes disponibles.',
  })
  @ApiResponse({ status: 200, description: 'Catálogo de reportes' })
  catalogo(@Res() res: Response) {
    res.json(this.service.catalogo());
  }

  @Get('procesos')
  @ApiOperation({
    summary: 'Reporte de procesos',
    description: 'Genera un reporte de procesos con filtros opcionales.',
  })
  @ApiResponse({ status: 200, description: 'Reporte de procesos (JSON o CSV)' })
  @ApiQuery({
    name: 'formato',
    type: String,
    required: false,
    description: 'Formato de salida (json, csv)',
  })
  @ApiQuery({ name: 'desde', type: String, required: false })
  @ApiQuery({ name: 'hasta', type: String, required: false })
  async procesos(@Query() q: Record<string, string>, @Res() res: Response) {
    this.send(this.service.formatResponse(await this.service.procesos(q)), res);
  }

  @Get('precios-planes')
  @ApiOperation({
    summary: 'Reporte de precios y planes',
    description: 'Genera un reporte de precios y planes.',
  })
  @ApiResponse({ status: 200, description: 'Reporte de precios' })
  @ApiQuery({ name: 'formato', type: String, required: false })
  @ApiQuery({ name: 'desde', type: String, required: false })
  @ApiQuery({ name: 'hasta', type: String, required: false })
  async preciosPlanes(
    @Query() q: Record<string, string>,
    @Res() res: Response,
  ) {
    this.send(
      this.service.formatResponse(await this.service.preciosPlanes(q)),
      res,
    );
  }

  @Get('clientes-info')
  @ApiOperation({
    summary: 'Reporte de información de clientes',
    description: 'Genera un reporte con datos de clientes.',
  })
  @ApiResponse({ status: 200, description: 'Reporte de clientes' })
  @ApiQuery({ name: 'formato', type: String, required: false })
  @ApiQuery({ name: 'desde', type: String, required: false })
  @ApiQuery({ name: 'hasta', type: String, required: false })
  async clientesInfo(@Query() q: Record<string, string>, @Res() res: Response) {
    this.send(
      this.service.formatResponse(await this.service.clientesInfo(q)),
      res,
    );
  }

  @Get('analisis-ventas')
  @ApiOperation({
    summary: 'Reporte de análisis de ventas',
    description: 'Genera un reporte de análisis de ventas.',
  })
  @ApiResponse({ status: 200, description: 'Reporte de ventas' })
  @ApiQuery({ name: 'formato', type: String, required: false })
  @ApiQuery({ name: 'desde', type: String, required: false })
  @ApiQuery({ name: 'hasta', type: String, required: false })
  async analisisVentas(
    @Query() q: Record<string, string>,
    @Res() res: Response,
  ) {
    this.send(
      this.service.formatResponse(await this.service.analisisVentas(q)),
      res,
    );
  }
}
