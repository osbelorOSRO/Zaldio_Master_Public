import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { OFFER_EVENT_TIPOS } from './n8n-offer-event-create.dto';

export class N8nOfferEventUpdateDto {
  @ApiPropertyOptional({
    description: 'ID de sesión del thread del evento a actualizar.',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  sessionId?: string;

  @ApiPropertyOptional({
    description: 'Etapa actual del pipeline.',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  stageActual?: string;

  @ApiPropertyOptional({
    description:
      'Tipo de oferta. `portabilidad_prepago` y `salto_prepago` habilitan ' +
      'los tramites SIMPLIFICA de portabilidad prepago y salto de prepago ' +
      'Movistar a plan (TASK-048).',
    enum: OFFER_EVENT_TIPOS,
  })
  @IsOptional()
  @IsString()
  @IsIn(OFFER_EVENT_TIPOS)
  tipo?: string;

  @ApiPropertyOptional({ description: 'Código de la oferta.', maxLength: 120 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  codigo?: string;

  @ApiPropertyOptional({
    description: 'Nueva decisión del cliente.',
    enum: ['acepta', 'objeta', 'rechaza', 'indefinido'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['acepta', 'objeta', 'rechaza', 'indefinido'])
  decision?: string;

  @ApiPropertyOptional({
    description:
      'Clave de idempotencia de la acción durable que actualiza la oferta.',
    maxLength: 180,
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  idempotencyKey?: string;
}
