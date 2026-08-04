import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export const SIMPLIFICA_COMMERCIAL_CHECK_TYPES = [
  'rut',
  'lineas',
  'habilitacion',
  'salto_rut',
  'salto_rut_linea',
] as const;

export type SimplificaCommercialCheckType =
  (typeof SIMPLIFICA_COMMERCIAL_CHECK_TYPES)[number];

export class SimplificaCommercialCheckCreateDto {
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsIn(SIMPLIFICA_COMMERCIAL_CHECK_TYPES)
  checkType!: SimplificaCommercialCheckType;

  @IsObject()
  subject!: Record<string, unknown>;

  @IsString()
  @IsNotEmpty()
  stageActual!: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @IsOptional()
  @IsIn(['legacy', 'shadow', 'canary', 'v3'])
  operationMode?: 'legacy' | 'shadow' | 'canary' | 'v3';
}
