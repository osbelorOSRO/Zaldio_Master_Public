// nestjs-doctor-ignore-file security/require-guards-on-endpoints -- healthchecks públicos por diseño, consumidos por monitoring/orquestador sin JWT; /ping está listado como ruta congelada en CLAUDE.md
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckResult } from '@nestjs/terminus';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('ping')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Ping',
    description:
      'Endpoint simple de verificación de disponibilidad del servidor.',
  })
  @ApiResponse({ status: 200, description: 'pong' })
  getPing(): string {
    return 'pong\n';
  }

  @Get('db')
  @HealthCheck()
  @ApiOperation({
    summary: 'Healthcheck DB y Redis',
    description: 'Verifica el estado de las conexiones a PostgreSQL y Redis.',
  })
  @ApiResponse({ status: 200, description: 'Estado de conexiones' })
  @ApiResponse({
    status: 503,
    description: 'Una o más conexiones no disponibles',
  })
  check(): Promise<HealthCheckResult> {
    return this.healthService.check();
  }
}
