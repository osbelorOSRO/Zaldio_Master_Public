import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { ACTION_TYPES } from '../constants/outbox.constants';
import { CHECKPOINT_STATUSES } from '../constants/checkpoint.constants';

export class SimplificaDecisionActionDto {
  @ApiProperty()
  @IsUUID()
  actionId!: string;

  @ApiProperty({ enum: ACTION_TYPES })
  @IsIn(ACTION_TYPES)
  type!: (typeof ACTION_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class SimplificaDecisionDto {
  @ApiProperty()
  @IsUUID()
  decisionId!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  previousNode!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  nextNode!: string;

  @ApiPropertyOptional({
    description:
      'flowId que este turno fija/cambia. Ausente si el turno no toca el flujo.',
  })
  @IsOptional()
  @IsString()
  flowId?: string;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  events?: unknown[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  statePatch?: Record<string, unknown>;
}

export class SimplificaCheckpointPatchDto {
  @ApiPropertyOptional()
  @IsOptional()
  pendingFocusId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  activeEvaluationId?: string | null;

  @ApiPropertyOptional({ enum: CHECKPOINT_STATUSES })
  @IsOptional()
  @IsIn(CHECKPOINT_STATUSES)
  status?: (typeof CHECKPOINT_STATUSES)[number];
}

export class SimplificaDecisionCommitDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  expectedRevision!: number;

  @ApiProperty({ type: SimplificaDecisionDto })
  @ValidateNested()
  @Type(() => SimplificaDecisionDto)
  decision!: SimplificaDecisionDto;

  @ApiPropertyOptional({ type: SimplificaCheckpointPatchDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => SimplificaCheckpointPatchDto)
  checkpointPatch?: SimplificaCheckpointPatchDto;

  @ApiPropertyOptional({ type: [SimplificaDecisionActionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SimplificaDecisionActionDto)
  actions?: SimplificaDecisionActionDto[];
}
