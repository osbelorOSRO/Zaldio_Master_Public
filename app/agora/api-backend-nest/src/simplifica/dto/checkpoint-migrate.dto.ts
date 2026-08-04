import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsString, Min } from 'class-validator';

/**
 * Body de POST /simplifica/v1/checkpoints/:sessionId/migrate (sección
 * 11.4/16.13, TASK-059). El diseño original (16.13) define solo
 * `targetFlowVersion` + `reason`, asumiendo que `performedBy` viene del
 * guard de panel/admin (JWT). Como este sprint reutiliza
 * `SimplificaAuthGuard` (token estático, sin identidad) para todas las
 * rutas nuevas por instrucción explícita, `performedBy` se agrega como
 * campo de body — ver notas de TASK-055 a 059.
 */
export class SimplificaCheckpointMigrateDto {
  @ApiProperty({
    description:
      'Nueva versión del flujo del hilo (mismo flowId del checkpoint). El ' +
      'nodeId actual del checkpoint debe existir como clave en la definición ' +
      'de esa versión, o la migración se rechaza (422).',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  targetFlowVersion!: number;

  @ApiProperty({
    description: 'Motivo de la migración manual (auditoría, sección 16.14).',
  })
  @IsString()
  reason!: string;

  @ApiProperty({
    description:
      'Usuario admin del panel que ejecuta la migración (auditoría, sección 16.14).',
  })
  @IsString()
  performedBy!: string;
}
