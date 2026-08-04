import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class ApplyLegalDeductionsDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  payroll_employee_result_id!: number;
}
