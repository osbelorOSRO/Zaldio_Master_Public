import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class N8nCommercialCheckCreateDto {
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsIn(['rut', 'lineas'])
  checkType!: 'rut' | 'lineas';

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

export class N8nCommercialCheckUpdateDto {
  @IsOptional()
  @IsString()
  precheckJobId?: string | null;

  @IsOptional()
  @IsIn(['queued', 'processing', 'completed', 'error', 'timeout'])
  status?: 'queued' | 'processing' | 'completed' | 'error' | 'timeout' | null;

  @IsOptional()
  @IsString()
  nuevoStage?: string | null;

  @IsOptional()
  @IsObject()
  result?: Record<string, unknown> | null;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
