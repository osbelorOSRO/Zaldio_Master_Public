import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

/**
 * Query de GET /simplifica/v1/config/runtime (sección 16.7). Todos los
 * parámetros son opcionales. La versión del catálogo de textos se resuelve
 * con esta prioridad (ver SimplificaConfigRuntimeService):
 *   1. `textCatalogVersion` explícito.
 *   2. `sessionId` → la versión fijada por el checkpoint de ese hilo
 *      (sección 11.1: no cambia por publicaciones posteriores).
 *   3. Ninguno → la versión actual configurada para nuevos bootstraps
 *      (SIMPLIFICA_TEXT_CATALOG_VERSION), misma fuente que usa el bootstrap.
 */
export class SimplificaConfigRuntimeQueryDto {
  @ApiPropertyOptional({
    description:
      'flowId del trámite, para traer solo el flujo activo relevante (sección 16.7).',
  })
  @IsOptional()
  @IsString()
  flowId?: string;

  @ApiPropertyOptional({
    description:
      'session_id del hilo. Si viene, la versión del catálogo se toma del ' +
      'checkpoint de ese hilo (la que fijó al bootstrap), no de la versión ' +
      'actual — así una publicación nueva no afecta hilos ya iniciados.',
  })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({
    description:
      'Versión explícita del catálogo de textos a devolver. Tiene prioridad ' +
      'sobre sessionId. Útil para inspección/diagnóstico de una versión puntual.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  textCatalogVersion?: number;

  @ApiPropertyOptional({
    description:
      'Versión explícita del catálogo de flujos a devolver (TASK-055). ' +
      'Misma prioridad que textCatalogVersion.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  flowVersion?: number;

  @ApiPropertyOptional({
    description:
      'Versión explícita del catálogo de prompts a devolver (TASK-055). ' +
      'Misma prioridad que textCatalogVersion.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  promptVersion?: number;

  @ApiPropertyOptional({
    description:
      'Canal para filtrar textos. Devuelve los textos de ese canal más los ' +
      'comunes (sin canal). Si se omite, devuelve todas las filas de la versión.',
  })
  @IsOptional()
  @IsString()
  channel?: string;
}
