import { IsOptional, IsString } from 'class-validator';

export class PipelineFilterDto {
  /** ISO date string, default: first day of current month */
  @IsOptional()
  @IsString()
  dateFrom?: string;

  /** ISO date string, default: last day of current month */
  @IsOptional()
  @IsString()
  dateTo?: string;

  /** Pass 'null' to filter threads with no flow assigned */
  @IsOptional()
  @IsString()
  flow?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  mode?: string;

  @IsOptional()
  @IsString()
  leadResult?: string;
}
