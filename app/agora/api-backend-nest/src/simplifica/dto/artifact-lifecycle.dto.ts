import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

/**
 * Body común de POST /simplifica/v1/config/:artifactType/publish y
 * .../rollback (sección 11.2.3/11.2.4, TASK-057/TASK-058). `performedBy`
 * viaja explícito en el body porque estas rutas reutilizan
 * `SimplificaAuthGuard` (token estático de servicio, sin identidad de
 * usuario) en vez del guard de panel/admin que sugiere la sección 16.13 —
 * decisión explícita de este sprint, ver notas de TASK-055 a 059.
 */
export class SimplificaArtifactLifecycleDto {
  @ApiProperty({
    description:
      'Versión del catálogo (flujo/texto/prompt) a publicar o revertir. ' +
      'Todas las filas de esa versión deben estar en el estado previo ' +
      'requerido por la transición (approved→published, published→rolled_back).',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @ApiProperty({
    description:
      'Usuario admin del panel que ejecuta la acción (auditoría, sección 16.14).',
  })
  @IsString()
  performedBy!: string;

  @ApiPropertyOptional({
    description:
      'Motivo de la publicación/rollback (auditoría, sección 16.14).',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}
