import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { SLOT_TYPES } from '../constants/slot.constants';

export class SimplificaSlotUpsertDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @ApiProperty({
    enum: SLOT_TYPES,
    description:
      'CAP no es un slot de SIMPLIFICA — no existe como valor válido acá.',
  })
  @IsIn(SLOT_TYPES)
  slotType!: (typeof SLOT_TYPES)[number];

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  value!: string;

  @ApiPropertyOptional({
    description:
      'Informativo — la persistencia detecta la corrección sola comparando fingerprint.',
  })
  @IsOptional()
  isCorrection?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
