import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

/**
 * Motivos de handoff (diseño técnico SIMPLIFICA v3, sección 16.5). Un solo
 * destino para los motivos (N-P06 cerrada) — el motivo es informativo para
 * el mensaje al cliente/auditoría, no dirige a colas distintas.
 *
 * `INELIGIBLE_QUANTITY` (TASK-045, 7.3): línea nueva tiene una regla de
 * elegibilidad crédito-vs-cantidad que portabilidad nunca tuvo — si el
 * cupo de crédito del cliente no cubre el precio total de las líneas
 * nuevas solicitadas, SIMPLIFICA no puede ofrecer nada y deriva a humano.
 */
export const HANDOFF_REASONS = [
  'EXPLICIT_REQUEST',
  'OUT_OF_SCOPE',
  'LOW_CONFIDENCE',
  'TECHNICAL_FAILURE',
  'SYSTEMIC_FAILURE',
  'FLOW_RULE',
  'INELIGIBLE_QUANTITY',
] as const;

export type HandoffReason = (typeof HANDOFF_REASONS)[number];

export class SimplificaHandoffPayloadDto {
  @ApiPropertyOptional({
    description: 'Historial de la conversación (opaco para el backend).',
  })
  @IsOptional()
  @IsString()
  history?: string;

  /**
   * DETERMINISTA, NO generado por LLM (sección 16.5, corrección 2026-07-20):
   * lo arma el Orquestador concatenando datos ya estructurados del
   * checkpoint/State y lo envía en el payload. El backend solo lo RECIBE.
   */
  @ApiProperty({
    description:
      'Resumen determinista del handoff, armado por el Orquestador a partir ' +
      'de datos ya estructurados (no LLM). El backend solo lo recibe.',
  })
  @IsString()
  @IsNotEmpty()
  summary!: string;

  @ApiPropertyOptional({
    description: 'Slots validados al momento del handoff (opaco).',
  })
  @IsOptional()
  validatedSlots?: unknown;

  @ApiProperty({ description: 'Nodo del flujo en curso al derivar.' })
  @IsString()
  @IsNotEmpty()
  currentNode!: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Foco pendiente (o null si no hay).',
  })
  @IsOptional()
  @IsString()
  pendingFocus?: string | null;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    description: 'Oferta presentada al cliente (o null si no hubo).',
  })
  @IsOptional()
  @IsObject()
  offerPresented?: Record<string, unknown> | null;
}

/**
 * POST /simplifica/v1/handoffs (sección 16.5 / TASK-028). Registra la traza
 * idempotente del handoff y cierra el checkpoint terminal `handed_off`.
 * La derivación a humano (`attention_mode = HUMAN` + `thread_stage`) debe
 * venir proyectada previamente por el commit de decisión; este endpoint no
 * usa ThreadControlUseCase como respaldo.
 */
export class SimplificaHandoffRequestDto {
  @ApiProperty({ description: 'session_id del hilo (threads.session_id).' })
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @ApiProperty({ enum: HANDOFF_REASONS, description: 'Motivo del handoff.' })
  @IsIn(HANDOFF_REASONS)
  reason!: HandoffReason;

  @ApiProperty({ type: SimplificaHandoffPayloadDto })
  @ValidateNested()
  @Type(() => SimplificaHandoffPayloadDto)
  payload!: SimplificaHandoffPayloadDto;

  @ApiProperty({
    description:
      'Clave de idempotencia obligatoria. Reintentar con la misma clave ' +
      'devuelve el mismo handoffId sin duplicar la traza ni el cierre de checkpoint.',
  })
  @IsString()
  @IsNotEmpty()
  idempotencyKey!: string;
}
