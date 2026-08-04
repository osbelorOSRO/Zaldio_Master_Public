import {
  IsBoolean,
  IsIn,
  IsInt,
  IsArray,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { Type } from 'class-transformer';
import { ThreadAssignmentScheduleEntryDto } from './thread-assignment-schedule-entry.dto';

export class UpdateThreadAssignmentSettingsDto {
  @IsOptional()
  @IsIn(['manual', 'claim', 'round_robin'])
  mode?: 'manual' | 'claim' | 'round_robin';

  @IsOptional()
  @IsIn(['by_phone_access', 'all_agents'])
  assignment_scope?: 'by_phone_access' | 'all_agents';

  @IsOptional()
  @IsBoolean()
  allow_reassignment?: boolean;

  @IsOptional()
  @IsBoolean()
  auto_assign_on_human?: boolean;

  @IsOptional()
  @IsBoolean()
  sticky_assignment?: boolean;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined
      ? null
      : Number(value),
  )
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(500)
  max_open_threads_per_user?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  queue_warning_minutes?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(2880)
  queue_critical_minutes?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ThreadAssignmentScheduleEntryDto)
  schedule?: ThreadAssignmentScheduleEntryDto[];
}
