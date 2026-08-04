import { Type } from 'class-transformer';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsBoundedJson } from './json-size.validator';
import { ATTENTION_MODES, THREAD_STATUSES } from '../thread-domain.constants';

export class UpdateThreadControlDto {
  @IsOptional()
  @IsString()
  @IsIn(THREAD_STATUSES)
  threadStatus?: string;

  @IsOptional()
  @IsString()
  @IsIn(ATTENTION_MODES)
  attentionMode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  threadStage?: string;

  @IsOptional()
  @IsObject()
  @IsBoundedJson({ maxBytes: 4096, maxDepth: 4 })
  @Type(() => Object)
  stageControl?: Record<string, unknown>;
}
