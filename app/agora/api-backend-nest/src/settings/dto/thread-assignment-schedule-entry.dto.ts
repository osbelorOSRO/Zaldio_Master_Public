import { IsBoolean, IsIn, IsOptional, Matches } from 'class-validator';

export class ThreadAssignmentScheduleEntryDto {
  @IsIn([0, 1, 2, 3, 4, 5, 6])
  weekday!: 0 | 1 | 2 | 3 | 4 | 5 | 6;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  start_time!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  end_time!: string;

  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
