import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * Vocabulario cerrado de `thread_offer_events.tipo` (matching `precios_planes`
 * catálogo de ofertas por trámite). `portabilidad_prepago` y `salto_prepago`
 * se agregan en TASK-048 para habilitar los 2 trámites nuevos de SIMPLIFICA
 * (diseño técnico v3, sección 12.6.2/12.6.4) — ambos exigen presentar oferta
 * y esperar aceptación antes de avanzar (regla transversal de la sección 12.6),
 * igual que `alta`/`portabilidad`. Fuente única para create/update/query.
 */
export const OFFER_EVENT_TIPOS = [
  'alta',
  'portabilidad',
  'portabilidad_prepago',
  'salto_prepago',
] as const;

export type OfferEventTipo = (typeof OFFER_EVENT_TIPOS)[number];

export class N8nOfferEventCreateDto {
  @ApiProperty({
    description:
      'ID de sesión del thread al que pertenece el evento de oferta.',
    maxLength: 255,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  sessionId!: string;

  @ApiProperty({
    description: 'Etapa actual del pipeline al crear el evento.',
    maxLength: 64,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  stageActual!: string;

  @ApiProperty({
    description:
      'Tipo de oferta. `portabilidad_prepago` y `salto_prepago` habilitan ' +
      'los tramites SIMPLIFICA de portabilidad prepago y salto de prepago ' +
      'Movistar a plan (TASK-048) — ambos presentan oferta igual que los ' +
      'tramites existentes (diseno tecnico v3, seccion 12.6).',
    enum: OFFER_EVENT_TIPOS,
  })
  @IsString()
  @MinLength(1)
  @IsIn(OFFER_EVENT_TIPOS)
  tipo!: string;

  @ApiProperty({ description: 'Código de la oferta.', maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  codigo!: string;

  @ApiPropertyOptional({
    description: 'Decisión inicial del cliente.',
    enum: ['acepta', 'objeta', 'rechaza', 'indefinido'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['acepta', 'objeta', 'rechaza', 'indefinido'])
  decision?: string;

  @ApiPropertyOptional({
    description:
      'Clave de idempotencia de la acción durable que presenta la oferta.',
    maxLength: 180,
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  idempotencyKey?: string;
}
