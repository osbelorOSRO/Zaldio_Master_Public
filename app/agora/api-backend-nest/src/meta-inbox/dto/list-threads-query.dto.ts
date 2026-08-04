import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ATTENTION_MODES, THREAD_STATUSES } from '../thread-domain.constants';

export class ListThreadsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? 50 : parseInt(value, 10)))
  @IsInt()
  @Min(1)
  @Max(200)
  limit: number = 50;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? 0 : parseInt(value, 10)))
  @IsInt()
  @Min(0)
  offset: number = 0;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeClosed: boolean = false;

  @IsOptional()
  @IsString()
  @IsIn(THREAD_STATUSES)
  statusView?: string;

  @IsOptional()
  @IsString()
  @IsIn(['PAGE', 'INSTAGRAM', 'WHATSAPP', 'FACEBOOK'])
  objectType?: string;

  @IsOptional()
  @IsString()
  @IsIn(ATTENTION_MODES)
  attentionMode?: string;

  @IsOptional()
  @IsString()
  @IsIn(['ALL', 'MINE', 'UNASSIGNED'])
  assignmentView?: string;
}
