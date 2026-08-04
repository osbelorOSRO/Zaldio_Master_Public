import { IsInt, IsOptional, Min } from 'class-validator';

export class ApplyVacationBonusDto {
  @IsInt()
  payroll_employee_result_id!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  manual_amount?: number;
}
