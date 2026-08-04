import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class N8nRagTurnRequestQueryDto {
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsOptional()
  @IsString()
  currentMessageId?: string;

  @IsOptional()
  @IsBoolean()
  includeSystem?: boolean;
}

export class N8nRagTurnEnsureCommercialChecksDto extends N8nRagTurnRequestQueryDto {
  @IsOptional()
  @IsString()
  rawText?: string | null;

  @IsOptional()
  @IsString()
  normalizedText?: string | null;

  @IsOptional()
  @IsString()
  mediaText?: string | null;
}

export class N8nTurnContextEnsureDto extends N8nRagTurnEnsureCommercialChecksDto {
  @IsString()
  @IsNotEmpty()
  eventId!: string;

  @IsIn([
    'incoming_message',
    'commercial_check_terminal',
    'buffered_message_resume',
    'retry',
  ])
  triggerType!:
    | 'incoming_message'
    | 'commercial_check_terminal'
    | 'buffered_message_resume'
    | 'retry';

  @IsOptional()
  @IsString()
  causationId?: string | null;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  @IsOptional()
  @IsIn(['legacy', 'shadow', 'canary', 'v3'])
  executionMode?: 'legacy' | 'shadow' | 'canary' | 'v3';

  @IsOptional()
  @IsString()
  originalMessageType?: string | null;

  @IsOptional()
  @IsString()
  textExtractionStatus?: string | null;
}

export class N8nTurnRunClaimDto {
  @IsString()
  @IsNotEmpty()
  turnId!: string;

  @IsUUID()
  attemptId!: string;

  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsIn([
    'incoming_message',
    'commercial_check_terminal',
    'buffered_message_resume',
    'retry',
  ])
  triggerType!:
    | 'incoming_message'
    | 'commercial_check_terminal'
    | 'buffered_message_resume'
    | 'retry';

  @IsString()
  @IsNotEmpty()
  contextFingerprint!: string;

  @IsString()
  @IsNotEmpty()
  leaseOwner!: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(300)
  leaseTtlSeconds?: number;

  @IsInt()
  @Min(0)
  threadVersion!: number;

  @IsString()
  @IsNotEmpty()
  currentMessageId!: string;

  @IsObject()
  context!: Record<string, unknown>;
}

export class N8nStageTransitionDto {
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsString()
  @IsNotEmpty()
  turnId!: string;

  @IsString()
  @IsNotEmpty()
  effectId!: string;

  @IsString()
  @IsNotEmpty()
  expectedStage!: string;

  @IsString()
  @IsNotEmpty()
  targetStage!: string;

  @IsOptional()
  @IsString()
  route?: string | null;

  @IsOptional()
  @IsString()
  reasonCode?: string | null;
}

export class N8nMemoryPatchOperationDto {
  @IsIn([
    'set_active_goal',
    'upsert_known_data',
    'open_question',
    'resolve_question',
    'set_do_not_ask',
    'set_active_menu',
    'clear_active_menu',
    'set_pending_operation',
    'clear_pending_operation',
  ])
  operation!:
    | 'set_active_goal'
    | 'upsert_known_data'
    | 'open_question'
    | 'resolve_question'
    | 'set_do_not_ask'
    | 'set_active_menu'
    | 'clear_active_menu'
    | 'set_pending_operation'
    | 'clear_pending_operation';

  @IsOptional()
  @IsString()
  key?: string;

  @IsOptional()
  @IsObject()
  value?: Record<string, unknown> | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  evidenceMessageIds?: string[];

  @IsOptional()
  @IsString()
  canonicalRef?: string;
}

export class N8nMemoryPatchDto {
  @IsInt()
  @Min(0)
  expectedRevision!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => N8nMemoryPatchOperationDto)
  operations!: N8nMemoryPatchOperationDto[];
}

export class N8nTurnResolutionPersistV1Dto {
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsString()
  @IsNotEmpty()
  resolutionId!: string;

  @IsString()
  @IsNotEmpty()
  contextFingerprint!: string;

  @IsString()
  @IsNotEmpty()
  resolverVersion!: string;

  @IsObject()
  interpretation!: Record<string, unknown>;

  @IsObject()
  decision!: Record<string, unknown>;

  @IsOptional()
  @ValidateNested()
  @Type(() => N8nMemoryPatchDto)
  memoryPatchProposal?: N8nMemoryPatchDto;

  @IsOptional()
  @IsObject()
  validation?: Record<string, unknown> | null;
}

export class N8nTurnEffectResultV1Dto {
  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsString()
  @IsNotEmpty()
  effectType!: string;

  @IsIn(['executed', 'skipped', 'failed'])
  status!: 'executed' | 'skipped' | 'failed';

  @IsOptional()
  @IsString()
  resultRef?: string | null;

  @IsOptional()
  @IsString()
  errorCode?: string | null;

  @IsOptional()
  @IsIn(['completed', 'waiting_external', 'error'])
  runStatus?: 'completed' | 'waiting_external' | 'error';

  @IsOptional()
  @IsBoolean()
  releaseLease?: boolean;
}

export class N8nRagTurnResponsePersistDto {
  @IsString()
  @IsNotEmpty()
  requestId!: string;

  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsInt()
  @Min(0)
  threadVersion!: number;

  @IsString()
  @IsNotEmpty()
  messageId!: string;

  @IsObject()
  ragTurnRequest!: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  turnInterpretation?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  contextDelta?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  policyDecision?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  orchestrationEnvelope?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  executionPlan?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  validation?: Record<string, unknown> | null;

  @IsIn(['received', 'completed', 'invalid', 'error'])
  status!: 'received' | 'completed' | 'invalid' | 'error';

  @IsOptional()
  @IsString()
  errorCode?: string | null;

  @IsOptional()
  @IsString()
  errorMessage?: string | null;
}

export class N8nCommandResultDto {
  @IsString()
  @IsNotEmpty()
  commandResultId!: string;

  @IsString()
  @IsNotEmpty()
  requestId!: string;

  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsString()
  @IsNotEmpty()
  commandId!: string;

  @IsString()
  @IsNotEmpty()
  commandType!: string;

  @IsIn(['executed', 'skipped', 'failed'])
  status!: 'executed' | 'skipped' | 'failed';

  @IsOptional()
  @IsObject()
  result?: Record<string, unknown> | null;

  @IsOptional()
  @IsString()
  errorCode?: string | null;

  @IsOptional()
  @IsString()
  errorMessage?: string | null;
}

export class N8nCommandResultsBatchDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => N8nCommandResultDto)
  results!: N8nCommandResultDto[];
}

export class N8nExecutionStepResultDto {
  @IsString()
  @IsNotEmpty()
  requestId!: string;

  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @IsString()
  @IsNotEmpty()
  stepId!: string;

  @IsString()
  @IsNotEmpty()
  sourceCommandType!: string;

  @IsIn(['executed', 'skipped', 'failed'])
  status!: 'executed' | 'skipped' | 'failed';

  @IsOptional()
  @IsString()
  idempotencyKey?: string | null;

  @IsOptional()
  @IsObject()
  result?: Record<string, unknown> | null;

  @IsOptional()
  @IsString()
  errorCode?: string | null;

  @IsOptional()
  @IsString()
  errorMessage?: string | null;
}

export class N8nExecutionStepResultsBatchDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => N8nExecutionStepResultDto)
  results!: N8nExecutionStepResultDto[];
}
