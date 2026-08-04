import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { EstadisticasService, type Filters } from './estadisticas.service';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';

@ApiTags('Estadísticas')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('metricas_supervision')
@Controller('estadisticas')
export class EstadisticasController {
  constructor(private readonly service: EstadisticasService) {}

  private buildFilters(q: Record<string, string | undefined>): Filters {
    return {
      from: new Date(q.from ?? new Date().toISOString()),
      to: new Date(q.to ?? new Date().toISOString()),
      canal: q.canal,
      sex: q.sex,
      ageRange: q.age_range,
    };
  }

  @Get('canales')
  getCanales(@Query('from') from: string, @Query('to') to: string) {
    return this.service.getCanales(new Date(from), new Date(to));
  }

  @Get('funnel')
  getFunnel(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('canal') canal?: string,
    @Query('sex') sex?: string,
    @Query('age_range') age_range?: string,
  ) {
    return this.service.getFunnel(
      this.buildFilters({ from, to, canal, sex, age_range }),
    );
  }

  @Get('leads')
  getLeads(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('canal') canal?: string,
    @Query('sex') sex?: string,
    @Query('age_range') age_range?: string,
  ) {
    return this.service.getLeads(
      this.buildFilters({ from, to, canal, sex, age_range }),
    );
  }

  @Get('ventas')
  getVentas(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('canal') canal?: string,
    @Query('sex') sex?: string,
    @Query('age_range') age_range?: string,
  ) {
    return this.service.getVentas(
      this.buildFilters({ from, to, canal, sex, age_range }),
    );
  }

  @Get('semanal')
  getSemanal(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('canal') canal?: string,
    @Query('sex') sex?: string,
    @Query('age_range') age_range?: string,
  ) {
    return this.service.getSemanal(
      this.buildFilters({ from, to, canal, sex, age_range }),
    );
  }

  @Get('anuncios')
  getAnuncios(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('canal') canal?: string,
    @Query('sex') sex?: string,
    @Query('age_range') age_range?: string,
  ) {
    return this.service.getAnuncios(
      this.buildFilters({ from, to, canal, sex, age_range }),
    );
  }

  @Get('agentes')
  getAgentes(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('canal') canal?: string,
    @Query('sex') sex?: string,
    @Query('age_range') age_range?: string,
  ) {
    return this.service.getAgentes(
      this.buildFilters({ from, to, canal, sex, age_range }),
    );
  }

  @Get('disponibilidad')
  getAvailability(@Query('from') from: string, @Query('to') to: string) {
    return this.service.getAvailability(new Date(from), new Date(to));
  }
}
