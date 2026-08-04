import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';

/**
 * Body de POST /simplifica/precheck/job-completed
 * (ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28). precheck-service
 * empuja esto apenas un job llega a estado terminal — sin importar el
 * checkType (rut/lineas) ni el validationType (monoLine/multiLine/
 * saltoMovistar), la forma del push es la misma para los 4 modes; el `mode`
 * es lo único que backend necesita para pedirle a precheck la decisión ya
 * tipada por su propio endpoint /decisions/{jobId}.
 */
export class PrecheckJobCompletedDto {
  @ApiProperty({
    description:
      'jobId de precheck-service (el mismo que devolvió POST /validate).',
  })
  @IsString()
  @IsNotEmpty()
  jobId!: string;

  @ApiProperty({
    description:
      'Mismo mode que se usó para crear el job — determina cómo backend interpreta la decisión.',
    enum: ['habilitacion', 'portabilidad', 'salto_rut', 'salto_rut_linea'],
  })
  @IsIn(['habilitacion', 'portabilidad', 'salto_rut', 'salto_rut_linea'])
  mode!: 'habilitacion' | 'portabilidad' | 'salto_rut' | 'salto_rut_linea';

  @ApiProperty({
    description:
      'Estado terminal técnico del job en precheck-service (independiente del resultado comercial).',
    enum: ['completed', 'error', 'timeout'],
  })
  @IsIn(['completed', 'error', 'timeout'])
  status!: 'completed' | 'error' | 'timeout';
}
